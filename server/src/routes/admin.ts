import { randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";

import { assertStaff, assertSuper } from "../access.js";
import { me, requireAuth } from "../auth.js";
import { exec, isDuplicate, one, query, tx, type Row } from "../db.js";
import { loginEmail, normalizeUsername } from "../domain.js";
import { HttpError, notFound, parse } from "../http.js";
import { logActivity, notify } from "../notify.js";
import { addMonthsUtc, likeEscape, plansFrom, startOfUtcMonth, updateById } from "../util.js";
import { passwordSchema } from "./auth.js";

export const adminRouter = Router();
adminRouter.use(requireAuth);

const uuid = z.string().uuid();
const named = (rows: Row[], key = "businesses") =>
  rows.map(({ business_name, ...r }) => ({ ...r, [key]: business_name === null || business_name === undefined ? null : { name: business_name } }));

adminRouter.get("/admin/dashboard", async (req, res) => {
  assertStaff(me(req));
  const month = startOfUtcMonth();
  const [b, users, pay, mrr, tickets, unread, cats, growth] = await Promise.all([
    one(
      `SELECT COUNT(*) AS businesses, COALESCE(SUM(status='pending'),0) AS pending, COALESCE(SUM(status='active'),0) AS active,
              COALESCE(SUM(status='suspended'),0) AS suspended, COALESCE(SUM(status='deactivated'),0) AS deactivated,
              COALESCE(SUM(status='active' AND subscription_expires_at IS NOT NULL AND subscription_expires_at <= NOW(3)),0) AS expired,
              COALESCE(SUM(category IN ('hotel','resort','lodge','guest_house')),0) AS hotels,
              COALESCE(SUM(category IN ('restaurant','cafe','bar')),0) AS restaurants
       FROM businesses`),
    one("SELECT COUNT(*) AS n FROM users"),
    one("SELECT COALESCE(SUM(amount),0) AS total, COALESCE(SUM(CASE WHEN paid_at >= ? THEN amount ELSE 0 END),0) AS month FROM subscription_payments", [month]),
    one(
      `SELECT COALESCE(SUM(p.price_monthly),0) AS mrr FROM businesses b JOIN plans p ON p.id = b.plan_id
       WHERE b.status = 'active' AND b.subscription_expires_at > NOW(3)`),
    one("SELECT COUNT(*) AS n FROM support_tickets WHERE status IN ('open','in_progress')"),
    one("SELECT COUNT(*) AS n FROM contact_messages WHERE NOT is_read"),
    query("SELECT category, COUNT(*) AS n FROM businesses GROUP BY category ORDER BY n DESC"),
    (async () => {
      const first = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 5, 1));
      const [biz, rev] = await Promise.all([
        query("SELECT DATE_FORMAT(created_at, '%Y-%m') AS m, COUNT(*) AS n FROM businesses WHERE created_at >= ? GROUP BY m", [first]),
        query("SELECT DATE_FORMAT(paid_at, '%Y-%m') AS m, SUM(amount) AS amount FROM subscription_payments WHERE paid_at >= ? GROUP BY m", [first]),
      ]);
      return Array.from({ length: 6 }, (_, i) => {
        const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1));
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
        return {
          month: d.toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }),
          businesses: Number(biz.find((r) => r["m"] === key)?.["n"] ?? 0),
          revenue: Number(rev.find((r) => r["m"] === key)?.["amount"] ?? 0),
        };
      });
    })(),
  ]);
  res.json({
    ...b, users: users?.["n"] ?? 0, revenue_total: pay?.["total"] ?? 0, revenue_month: pay?.["month"] ?? 0, mrr: mrr?.["mrr"] ?? 0,
    open_tickets: tickets?.["n"] ?? 0, unread_messages: unread?.["n"] ?? 0, by_category: cats, growth,
  });
});

adminRouter.get("/admin/businesses", async (req, res) => {
  assertStaff(me(req));
  const status = typeof req.query["status"] === "string" ? req.query["status"] : "";
  const term = typeof req.query["q"] === "string" ? req.query["q"].trim().slice(0, 100) : "";
  const where: string[] = [];
  const params: unknown[] = [];
  if (["pending", "active", "suspended", "deactivated"].includes(status)) {
    where.push("status = ?");
    params.push(status);
  }
  if (term) {
    where.push("(name LIKE ? OR email LIKE ? OR city LIKE ?)");
    const like = `%${likeEscape(term)}%`;
    params.push(like, like, like);
  }
  res.json(await query(`SELECT * FROM businesses ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, id LIMIT 300`, params));
});

/** Approve, suspend, deactivate or reactivate. A first approval starts a 14-day trial. */
adminRouter.patch("/admin/businesses/:id", async (req, res) => {
  const user = me(req);
  assertSuper(user);
  const id = parse(uuid, req.params["id"]);
  const { status } = parse(z.object({ status: z.enum(["pending", "active", "suspended", "deactivated"]) }), req.body);
  await tx(async (c) => {
    const b = await one("SELECT * FROM businesses WHERE id = ? FOR UPDATE", [id], c);
    if (!b) throw notFound("That business");
    if (b["status"] === status) return;
    if (status === "active" && !b["subscription_expires_at"]) {
      await exec(
        "UPDATE businesses SET status = ?, subscription_started_at = NOW(3), subscription_expires_at = DATE_ADD(NOW(3), INTERVAL 14 DAY) WHERE id = ?",
        [status, id], c,
      );
    } else {
      await exec("UPDATE businesses SET status = ? WHERE id = ?", [status, id], c);
    }
    await logActivity({ actorId: user.id, businessId: id, action: "business_status_changed", details: `${b["name"]}: ${b["status"]} → ${status}` }, c);
    await notify.businessStatus({ id, name: b["name"], status }, user.id, c);
  });
  res.json({ ok: true });
});

const paymentBody = z.object({
  plan_id: z.string().uuid(),
  amount: z.number().min(0, "Amount cannot be negative").max(999999999999),
  months: z.number().int().min(1, "Months must be between 1 and 36").max(36, "Months must be between 1 and 36"),
  method: z.enum(["cash", "mobile_money", "bank", "online"]),
  reference: z.string().trim().max(120).default(""),
});

/** Records a payment and extends the subscription from today, or from its current end if that is later. */
adminRouter.post("/admin/businesses/:id/payments", async (req, res) => {
  const user = me(req);
  assertSuper(user);
  const id = parse(uuid, req.params["id"]);
  const p = parse(paymentBody, req.body);
  const out = await tx(async (c) => {
    const b = await one("SELECT * FROM businesses WHERE id = ? FOR UPDATE", [id], c);
    if (!b) throw new HttpError(404, "Business not found");
    const plan = await one("SELECT * FROM plans WHERE id = ?", [p.plan_id], c);
    if (!plan) throw new HttpError(404, "Plan not found");
    const now = new Date();
    const current = b["subscription_expires_at"] as Date | null;
    const start = current && current > now ? current : now;
    const end = addMonthsUtc(start, p.months);
    const payId = randomUUID();
    await exec(
      `INSERT INTO subscription_payments (id, business_id, plan_id, plan_name, amount, currency, months, method, reference, period_start, period_end, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [payId, id, p.plan_id, plan["name"], p.amount, plan["currency"], p.months, p.method, p.reference || null, start, end, user.id], c,
    );
    await exec(
      `UPDATE businesses SET plan_id = ?, requested_plan_id = NULL, subscription_started_at = COALESCE(subscription_started_at, NOW(3)),
              subscription_expires_at = ? WHERE id = ?`,
      [p.plan_id, end, id], c,
    );
    await logActivity({
      actorId: user.id, businessId: id, action: "payment_recorded",
      details: `${b["name"]} paid ${p.amount} ${plan["currency"]} for ${plan["name"]} (${p.months} month(s))`,
    }, c);
    await notify.payment(id, { amount: p.amount, currency: plan["currency"], plan_name: plan["name"], period_end: end }, user.id, c);
    return payId;
  });
  res.status(201).json({ id: out });
});

adminRouter.get("/admin/payments", async (req, res) => {
  assertStaff(me(req));
  res.json(
    named(await query(
      `SELECT sp.*, b.name AS business_name FROM subscription_payments sp LEFT JOIN businesses b ON b.id = sp.business_id
       ORDER BY sp.paid_at DESC, sp.id LIMIT 300`)),
  );
});

adminRouter.get("/admin/users", async (req, res) => {
  assertStaff(me(req));
  const [users, members, roles] = await Promise.all([
    query("SELECT id, email, full_name, username, phone, created_at FROM users ORDER BY created_at DESC, id LIMIT 500"),
    query(
      `SELECT m.user_id, m.role, m.is_active, b.name AS business_name FROM business_members m JOIN businesses b ON b.id = m.business_id ORDER BY m.created_at`),
    query("SELECT user_id, role FROM user_roles"),
  ]);
  res.json(
    users.map((u) => ({
      ...u,
      business_members: members.filter((m) => m["user_id"] === u["id"]).map((m) => ({ role: m["role"], is_active: m["is_active"], businesses: { name: m["business_name"] } })),
      platformRoles: roles.filter((r) => r["user_id"] === u["id"]).map((r) => r["role"]),
    })),
  );
});

adminRouter.get("/admin/tickets", async (req, res) => {
  assertStaff(me(req));
  res.json(
    named(await query(
      `SELECT t.*, b.name AS business_name FROM support_tickets t LEFT JOIN businesses b ON b.id = t.business_id
       ORDER BY t.updated_at DESC, t.id LIMIT 300`)),
  );
});

adminRouter.get("/admin/messages", async (req, res) => {
  assertStaff(me(req));
  res.json(await query("SELECT * FROM contact_messages ORDER BY created_at DESC, id LIMIT 300"));
});

adminRouter.patch("/admin/messages/:id", async (req, res) => {
  assertStaff(me(req));
  await exec("UPDATE contact_messages SET is_read = 1 WHERE id = ?", [parse(uuid, req.params["id"])]);
  res.json({ ok: true });
});

adminRouter.delete("/admin/messages/:id", async (req, res) => {
  assertStaff(me(req));
  await exec("DELETE FROM contact_messages WHERE id = ?", [parse(uuid, req.params["id"])]);
  res.json({ ok: true });
});

adminRouter.get("/admin/activity", async (req, res) => {
  assertStaff(me(req));
  res.json(
    named(await query(
      `SELECT a.*, b.name AS business_name FROM activity_logs a LEFT JOIN businesses b ON b.id = a.business_id
       ORDER BY a.created_at DESC, a.id LIMIT 300`)),
  );
});

// ---------------------------------------------------------------- plans

const planBody = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
  price_monthly: z.number().min(0).max(999999999),
  currency: z.string().trim().min(1).max(5),
  max_branches: z.number().int().min(1).max(1000),
  features: z.array(z.string().trim().min(1).max(200)).max(40),
  sort_order: z.number().int().min(0).max(100000).default(0),
  is_active: z.boolean().default(true),
});

adminRouter.post("/admin/plans", async (req, res) => {
  assertSuper(me(req));
  const p = parse(planBody, req.body);
  const id = randomUUID();
  await exec(
    "INSERT INTO plans (id, name, description, price_monthly, currency, features, max_branches, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, p.name, p.description, p.price_monthly, p.currency, JSON.stringify(p.features), p.max_branches, p.is_active ? 1 : 0, p.sort_order],
  );
  res.status(201).json(plansFrom(await query("SELECT * FROM plans WHERE id = ?", [id]))[0]);
});

adminRouter.patch("/admin/plans/:id", async (req, res) => {
  assertSuper(me(req));
  const id = parse(uuid, req.params["id"]);
  const p = parse(planBody.partial(), req.body);
  await updateById("plans", id, { ...p, ...(p.features ? { features: JSON.stringify(p.features) } : {}) });
  res.json({ ok: true });
});

adminRouter.delete("/admin/plans/:id", async (req, res) => {
  assertSuper(me(req));
  await exec("DELETE FROM plans WHERE id = ?", [parse(uuid, req.params["id"])]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- platform staff accounts

adminRouter.post("/admin/support-admins", async (req, res) => {
  const user = me(req);
  assertSuper(user);
  const b = parse(
    z.object({ username: z.string().trim().min(3).max(30), password: passwordSchema, fullName: z.string().trim().min(2).max(80) }),
    req.body,
  );
  const name = normalizeUsername(b.username);
  const email = name ? loginEmail(name) : null;
  if (!name || !email) throw new HttpError(400, "Usernames use 3–30 letters, numbers, dots, dashes or underscores.");
  const userId = randomUUID();
  const hash = await bcrypt.hash(b.password, 11);
  try {
    await tx(async (c) => {
      await exec("INSERT INTO users (id, email, password_hash, full_name, username) VALUES (?, ?, ?, ?, ?)", [userId, email, hash, b.fullName, name], c);
      await exec("INSERT INTO user_roles (id, user_id, role) VALUES (?, ?, 'support_admin')", [randomUUID(), userId], c);
      await logActivity({ actorId: user.id, businessId: null, action: "support_admin_added", details: `${b.fullName} (${name})` }, c);
    });
  } catch (e) {
    if (isDuplicate(e)) throw new HttpError(409, "That username is already taken.");
    throw e;
  }
  res.status(201).json({ ok: true });
});

adminRouter.delete("/admin/support-admins/:id", async (req, res) => {
  const user = me(req);
  assertSuper(user);
  const target = parse(uuid, req.params["id"]);
  await exec("DELETE FROM user_roles WHERE user_id = ? AND role = 'support_admin'", [target]);
  await logActivity({ actorId: user.id, businessId: null, action: "support_admin_removed", details: target });
  res.json({ ok: true });
});

adminRouter.post("/admin/users/:id/reset-password", async (req, res) => {
  const user = me(req);
  assertSuper(user);
  const target = parse(uuid, req.params["id"]);
  const { password } = parse(z.object({ password: passwordSchema }), req.body);
  if (target === user.id) throw new HttpError(400, "Change your own password from Settings.");
  const result = await exec("UPDATE users SET password_hash = ?, password_changed_at = NOW(3) WHERE id = ?", [await bcrypt.hash(password, 11), target]);
  if (result.affectedRows === 0) throw notFound("That user");
  await logActivity({ actorId: user.id, businessId: null, action: "password_reset", details: `Password reset for user ${target}` });
  res.json({ ok: true });
});
