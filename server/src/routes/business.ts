import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import bcrypt from "bcryptjs";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";

import { assertCanRead, assertManager, assertWorking, isManagerOf, isPlatformStaff, membershipOf } from "../access.js";
import { me, requireAuth } from "../auth.js";
import { config } from "../config.js";
import { exec, isDuplicate, one, query, tx, type Row } from "../db.js";
import { CATEGORY_VALUES, isLodging, loginEmail, MANAGER_ROLES, normalizeUsername, STAFF_ROLE_VALUES } from "../domain.js";
import { HttpError, notFound, parse } from "../http.js";
import { logActivity } from "../notify.js";
import { startOfUtcDay, startOfUtcMonth, updateById } from "../util.js";
import { passwordSchema } from "./auth.js";

export const businessRouter = Router();
businessRouter.use(requireAuth);

const bidOf = (req: { params: Record<string, string | string[] | undefined> }) => parse(z.string().uuid(), req.params["bid"]);
const idOf = (req: { params: Record<string, string | string[] | undefined> }, name = "id") => parse(z.string().uuid(), req.params[name]);

/** Loads a row that belongs to a business, or answers 404. */
async function loadRow(table: string, id: string): Promise<Row> {
  const row = await one(`SELECT * FROM \`${table}\` WHERE id = ?`, [id]);
  if (!row) throw notFound();
  return row;
}

// ---------------------------------------------------------------- reading

businessRouter.get("/businesses/:bid/dashboard", async (req, res) => {
  const bid = bidOf(req);
  await assertCanRead(me(req), bid);
  const day = startOfUtcDay();
  const month = startOfUtcMonth();
  const [units, orders, requests, reservations, rating, popular] = await Promise.all([
    one(
      `SELECT COALESCE(SUM(kind='table'),0) AS tables_total, COALESCE(SUM(kind='table' AND status='occupied'),0) AS tables_occupied,
              COALESCE(SUM(kind='room'),0) AS rooms_total, COALESCE(SUM(kind='room' AND status='available'),0) AS rooms_available,
              COALESCE(SUM(kind='room' AND status='occupied'),0) AS rooms_occupied, COALESCE(SUM(kind='room' AND status='reserved'),0) AS rooms_reserved
       FROM units WHERE business_id = ?`,
      [bid],
    ),
    one(
      `SELECT COALESCE(SUM(created_at >= ?),0) AS orders_today,
              COALESCE(SUM(status IN ('pending','confirmed','preparing','ready','out_for_delivery')),0) AS orders_pending,
              COALESCE(SUM(status = 'completed'),0) AS orders_completed, COALESCE(SUM(status = 'cancelled'),0) AS orders_cancelled,
              COALESCE(SUM(CASE WHEN status <> 'cancelled' AND created_at >= ? THEN total ELSE 0 END),0) AS revenue_today,
              COALESCE(SUM(CASE WHEN status <> 'cancelled' AND created_at >= ? THEN total ELSE 0 END),0) AS revenue_month
       FROM orders WHERE business_id = ?`,
      [day, day, month, bid],
    ),
    one("SELECT COUNT(*) AS n FROM service_requests WHERE business_id = ? AND status IN ('pending','accepted','in_progress')", [bid]),
    one("SELECT COUNT(*) AS n FROM reservations WHERE business_id = ? AND status IN ('pending','confirmed') AND starts_at >= NOW(3)", [bid]),
    one("SELECT ROUND(AVG(rating), 1) AS avg, COUNT(*) AS n FROM feedback WHERE business_id = ?", [bid]),
    query(
      `SELECT oi.name, CAST(SUM(oi.quantity) AS SIGNED) AS qty FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.business_id = ? AND o.status <> 'cancelled' AND o.created_at >= DATE_SUB(NOW(3), INTERVAL 30 DAY)
       GROUP BY oi.name ORDER BY qty DESC, oi.name LIMIT 5`,
      [bid],
    ),
  ]);
  res.json({
    ...units, ...orders,
    requests_pending: requests?.["n"] ?? 0,
    reservations_upcoming: reservations?.["n"] ?? 0,
    rating_avg: rating?.["avg"] ?? null,
    rating_count: rating?.["n"] ?? 0,
    popular,
  });
});

businessRouter.get("/businesses/:bid/report", async (req, res) => {
  const bid = bidOf(req);
  await assertCanRead(me(req), bid);
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const from = parse(date, req.query["from"]);
  const to = parse(date, req.query["to"]);
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  if (!(start < end) || end.getTime() - start.getTime() > 367 * 86400000) throw new HttpError(400, "Choose a date range of up to one year.");
  const w = [bid, start, end];
  const [totals, daily, byStatus, byMethod, byUnit, topItems, requests, rating] = await Promise.all([
    one(
      `SELECT COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total ELSE 0 END),0) AS revenue,
              COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total ELSE 0 END),0) AS paid,
              COALESCE(SUM(CASE WHEN payment_status = 'unpaid' AND status <> 'cancelled' THEN total ELSE 0 END),0) AS outstanding
       FROM orders WHERE business_id = ? AND created_at >= ? AND created_at < ?`, w),
    query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS n, COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total ELSE 0 END),0) AS rev
       FROM orders WHERE business_id = ? AND created_at >= ? AND created_at < ? GROUP BY day`, w),
    query("SELECT status, COUNT(*) AS n FROM orders WHERE business_id = ? AND created_at >= ? AND created_at < ? GROUP BY status ORDER BY n DESC", w),
    query(
      `SELECT COALESCE(payment_method, 'not set') AS method, COUNT(*) AS n, COALESCE(SUM(total),0) AS amount FROM orders
       WHERE business_id = ? AND created_at >= ? AND created_at < ? AND status <> 'cancelled' GROUP BY method ORDER BY amount DESC`, w),
    query(
      `SELECT COALESCE(NULLIF(unit_label, ''), '—') AS unit, COUNT(*) AS n, COALESCE(SUM(total),0) AS amount FROM orders
       WHERE business_id = ? AND created_at >= ? AND created_at < ? AND status <> 'cancelled' GROUP BY unit ORDER BY amount DESC LIMIT 10`, w),
    query(
      `SELECT oi.name, CAST(SUM(oi.quantity) AS SIGNED) AS qty, SUM(oi.quantity * oi.unit_price) AS amount
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.business_id = ? AND o.created_at >= ? AND o.created_at < ? AND o.status <> 'cancelled'
       GROUP BY oi.name ORDER BY qty DESC, oi.name LIMIT 10`, w),
    query("SELECT service_type, COUNT(*) AS n FROM service_requests WHERE business_id = ? AND created_at >= ? AND created_at < ? GROUP BY service_type ORDER BY n DESC", w),
    one("SELECT ROUND(AVG(rating), 1) AS avg, COUNT(*) AS n FROM feedback WHERE business_id = ? AND created_at >= ? AND created_at < ?", w),
  ]);
  const byDay = new Map(daily.map((d) => [d["day"] as string, d]));
  const days: { day: string; orders: number; revenue: number }[] = [];
  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    const row = byDay.get(key);
    days.push({ day: key, orders: Number(row?.["n"] ?? 0), revenue: Number(row?.["rev"] ?? 0) });
  }
  res.json({
    orders: totals?.["orders"] ?? 0, revenue: totals?.["revenue"] ?? 0, paid: totals?.["paid"] ?? 0, outstanding: totals?.["outstanding"] ?? 0,
    daily: days, by_status: byStatus, by_method: byMethod, by_unit: byUnit, top_items: topItems, requests,
    rating_avg: rating?.["avg"] ?? null, rating_count: rating?.["n"] ?? 0,
  });
});

businessRouter.get("/businesses/:bid/orders", async (req, res) => {
  const bid = bidOf(req);
  await assertCanRead(me(req), bid);
  const orders = await query("SELECT * FROM orders WHERE business_id = ? ORDER BY created_at DESC, id LIMIT 150", [bid]);
  const items = orders.length
    ? await query("SELECT id, order_id, name, quantity, unit_price FROM order_items WHERE order_id IN (?)", [orders.map((o) => o["id"])])
    : [];
  res.json(orders.map((o) => ({ ...o, order_items: items.filter((i) => i["order_id"] === o["id"]).map(({ order_id: _o, ...i }) => i) })));
});

const lists: Record<string, string> = {
  requests: "SELECT * FROM service_requests WHERE business_id = ? ORDER BY created_at DESC, id LIMIT 150",
  branches: "SELECT * FROM branches WHERE business_id = ? ORDER BY created_at",
  units: "SELECT * FROM units WHERE business_id = ? ORDER BY kind, label LIMIT 1000",
  reservations: "SELECT * FROM reservations WHERE business_id = ? ORDER BY starts_at DESC, id LIMIT 300",
  feedback: "SELECT * FROM feedback WHERE business_id = ? ORDER BY created_at DESC, id LIMIT 300",
};
for (const [name, sql] of Object.entries(lists)) {
  businessRouter.get(`/businesses/:bid/${name}`, async (req, res) => {
    const bid = bidOf(req);
    await assertCanRead(me(req), bid);
    res.json(await query(sql, [bid]));
  });
}

businessRouter.get("/businesses/:bid/menu", async (req, res) => {
  const bid = bidOf(req);
  await assertCanRead(me(req), bid);
  const [categories, items] = await Promise.all([
    query("SELECT * FROM menu_categories WHERE business_id = ? ORDER BY sort_order, name", [bid]),
    query("SELECT * FROM menu_items WHERE business_id = ? ORDER BY name LIMIT 1000", [bid]),
  ]);
  res.json({ categories, items });
});

businessRouter.get("/businesses/:bid/team", async (req, res) => {
  const bid = bidOf(req);
  const user = me(req);
  if (isPlatformStaff(user) || (await isManagerOf(user, bid))) {
    return void res.json(await query("SELECT * FROM business_members WHERE business_id = ? ORDER BY created_at", [bid]));
  }
  res.json(await query("SELECT * FROM business_members WHERE business_id = ? AND user_id = ?", [bid, user.id]));
});

businessRouter.get("/businesses/:bid/payments", async (req, res) => {
  const bid = bidOf(req);
  const user = me(req);
  if (!isPlatformStaff(user)) await assertManager(user, bid);
  res.json(await query("SELECT * FROM subscription_payments WHERE business_id = ? ORDER BY paid_at DESC, id", [bid]));
});

// ---------------------------------------------------------------- the business itself

const optionalText = (n: number) => z.string().trim().max(n).nullable().optional();
const businessPatch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: z.enum(CATEGORY_VALUES).optional(),
  description: z.string().trim().max(1000).optional(),
  email: optionalText(255),
  phone: optionalText(40),
  website: optionalText(200),
  country: optionalText(80),
  city: optionalText(80),
  address: optionalText(200),
  registration_number: optionalText(80),
  currency: z.string().trim().min(1).max(5).optional(),
  requested_plan_id: z.string().uuid().nullable().optional(),
});

// Owners and admins edit the profile. Status, plan, owner and subscription dates are never taken from this call:
// only the platform admin changes them, through the admin endpoints.
businessRouter.patch("/businesses/:bid", async (req, res) => {
  const bid = bidOf(req);
  await assertManager(me(req), bid);
  const patch = parse(businessPatch, req.body);
  if (patch.requested_plan_id) {
    const plan = await one("SELECT id FROM plans WHERE id = ? AND is_active", [patch.requested_plan_id]);
    if (!plan) throw new HttpError(400, "That plan is not available.");
  }
  await updateById("businesses", bid, patch);
  res.json(await one("SELECT * FROM businesses WHERE id = ?", [bid]));
});

const DELETABLE = ["orders", "reservations", "feedback", "menu", "units"] as const;

async function assertCanDeleteData(userId: string, bid: string) {
  const m = await membershipOf(userId, bid);
  if (!m?.is_active || !["owner", "admin"].includes(m.role)) throw new HttpError(403, "Only the owner or an admin of this business can delete its data.");
}

/** How many records of each kind there are, and how many are older than a given number of days. */
businessRouter.get("/businesses/:bid/data-summary", async (req, res) => {
  const bid = bidOf(req);
  await assertCanDeleteData(me(req).id, bid);
  const days = z.coerce.number().int().min(1).max(3650).optional().parse(req.query["older_than_days"]);
  const cutoff = days ? new Date(Date.now() - days * 86_400_000) : null;
  const count = async (table: string, col: string) => {
    const r = await one(
      `SELECT COUNT(*) AS total, COALESCE(SUM(${cutoff ? `${col} < ?` : "1"}), 0) AS matching FROM ${table} WHERE business_id = ?`,
      cutoff ? [cutoff, bid] : [bid],
    );
    return { total: Number(r?.["total"] ?? 0), matching: Number(r?.["matching"] ?? 0) };
  };
  const [orders, requests, reservations, feedback, menu, units] = await Promise.all([
    count("orders", "created_at"), count("service_requests", "created_at"), count("reservations", "starts_at"),
    count("feedback", "created_at"), count("menu_items", "created_at"), count("units", "created_at"),
  ]);
  res.json({
    orders: { total: orders.total + requests.total, matching: orders.matching + requests.matching },
    reservations, feedback,
    menu: { total: menu.total, matching: menu.total },
    units: { total: units.total, matching: units.total },
  });
});

businessRouter.post("/businesses/:bid/delete-data", async (req, res) => {
  const bid = bidOf(req);
  const user = me(req);
  const { what, older_than_days } = parse(
    z.object({
      what: z.array(z.enum(DELETABLE)).min(1, "Choose what to delete."),
      older_than_days: z.number().int().min(1).max(3650).optional(),
    }),
    req.body,
  );
  await assertCanDeleteData(user.id, bid);
  const cutoff = older_than_days ? new Date(Date.now() - older_than_days * 86_400_000) : null;
  // Orders, requests, reservations and feedback can be limited to older records; the menu and tables are removed whole.
  const when = (col: string) => (cutoff ? { sql: ` AND ${col} < ?`, args: [cutoff] } : { sql: "", args: [] as Date[] });
  await tx(async (c) => {
    if (what.includes("orders")) {
      const w = when("created_at");
      await exec(`DELETE FROM orders WHERE business_id = ?${w.sql}`, [bid, ...w.args], c);
      await exec(`DELETE FROM service_requests WHERE business_id = ?${w.sql}`, [bid, ...w.args], c);
    }
    if (what.includes("reservations")) {
      const w = when("starts_at");
      await exec(`DELETE FROM reservations WHERE business_id = ?${w.sql}`, [bid, ...w.args], c);
    }
    if (what.includes("feedback")) {
      const w = when("created_at");
      await exec(`DELETE FROM feedback WHERE business_id = ?${w.sql}`, [bid, ...w.args], c);
    }
    if (what.includes("menu")) {
      await exec("DELETE FROM menu_items WHERE business_id = ?", [bid], c);
      await exec("DELETE FROM menu_categories WHERE business_id = ?", [bid], c);
    }
    if (what.includes("units")) await exec("DELETE FROM units WHERE business_id = ?", [bid], c);
    await logActivity({
      actorId: user.id, businessId: bid, action: "Business data deleted",
      details: `${what.join(", ")}${older_than_days ? ` (older than ${older_than_days} days)` : ""}`,
    }, c);
  });
  if (what.includes("menu")) await fs.rm(path.join(config.uploadDir, "menu-images", bid), { recursive: true, force: true });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- orders, requests, reservations, feedback

const orderPatch = z.object({
  status: z.enum(["pending", "confirmed", "preparing", "ready", "out_for_delivery", "completed", "cancelled"]).optional(),
  payment_status: z.enum(["unpaid", "paid", "refunded"]).optional(),
  payment_method: z.enum(["cash", "mobile_money", "bank", "online"]).nullable().optional(),
});

businessRouter.patch("/orders/:id", async (req, res) => {
  const row = await loadRow("orders", idOf(req));
  await assertWorking(me(req), row["business_id"]);
  await updateById("orders", row["id"], parse(orderPatch, req.body));
  res.json({ ok: true });
});

businessRouter.patch("/service-requests/:id", async (req, res) => {
  const row = await loadRow("service_requests", idOf(req));
  await assertWorking(me(req), row["business_id"]);
  const patch = parse(
    z.object({
      status: z.enum(["pending", "accepted", "in_progress", "completed", "cancelled"]).optional(),
      assigned_to: z.string().uuid().nullable().optional(),
    }),
    req.body,
  );
  if (patch.assigned_to) {
    const m = await membershipOf(patch.assigned_to, row["business_id"]);
    if (!m?.is_active) throw new HttpError(400, "That person is not on this business's team.");
  }
  await updateById("service_requests", row["id"], patch);
  res.json({ ok: true });
});

const reservationBody = z.object({
  customer_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().max(255).nullable().optional(),
  party_size: z.number().int().min(1).max(10000),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime().nullable().optional(),
  unit_id: z.string().uuid().nullable().optional(),
  status: z.enum(["pending", "confirmed", "checked_in", "completed", "cancelled"]),
  note: z.string().trim().max(500).nullable().optional(),
});

async function reservationRow(bid: string, body: z.infer<typeof reservationBody>) {
  if (body.ends_at && new Date(body.ends_at) <= new Date(body.starts_at)) throw new HttpError(400, "Departure must be after arrival.");
  let branchId: string | null = null;
  if (body.unit_id) {
    const unit = await one("SELECT business_id, branch_id FROM units WHERE id = ?", [body.unit_id]);
    if (!unit || unit["business_id"] !== bid) throw new HttpError(400, "That table or room does not belong to this business.");
    branchId = unit["branch_id"];
  }
  return {
    customer_name: body.customer_name, phone: body.phone || null, email: body.email || null, party_size: body.party_size,
    starts_at: new Date(body.starts_at), ends_at: body.ends_at ? new Date(body.ends_at) : null,
    unit_id: body.unit_id ?? null, branch_id: branchId, status: body.status, note: body.note || null,
  };
}

businessRouter.post("/businesses/:bid/reservations", async (req, res) => {
  const bid = bidOf(req);
  await assertWorking(me(req), bid);
  const row = await reservationRow(bid, parse(reservationBody, req.body));
  const id = randomUUID();
  await exec(
    `INSERT INTO reservations (id, business_id, branch_id, unit_id, customer_name, phone, email, party_size, starts_at, ends_at, status, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, bid, row.branch_id, row.unit_id, row.customer_name, row.phone, row.email, row.party_size, row.starts_at, row.ends_at, row.status, row.note],
  );
  res.status(201).json({ id });
});

businessRouter.patch("/reservations/:id", async (req, res) => {
  const existing = await loadRow("reservations", idOf(req));
  await assertWorking(me(req), existing["business_id"]);
  await updateById("reservations", existing["id"], await reservationRow(existing["business_id"], parse(reservationBody, req.body)));
  res.json({ ok: true });
});

businessRouter.delete("/reservations/:id", async (req, res) => {
  const existing = await loadRow("reservations", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  await exec("DELETE FROM reservations WHERE id = ?", [existing["id"]]);
  res.json({ ok: true });
});

businessRouter.patch("/feedback/:id", async (req, res) => {
  const existing = await loadRow("feedback", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  const { response } = parse(z.object({ response: z.string().trim().min(1).max(2000) }), req.body);
  await exec("UPDATE feedback SET response = ?, responded_at = NOW(3) WHERE id = ?", [response, existing["id"]]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- branches

const branchBody = z.object({
  name: z.string().trim().min(1).max(120),
  city: z.string().trim().max(80).nullable().optional(),
  address: z.string().trim().max(200).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  is_active: z.boolean().default(true),
});

businessRouter.post("/businesses/:bid/branches", async (req, res) => {
  const bid = bidOf(req);
  await assertManager(me(req), bid);
  const b = parse(branchBody, req.body);
  const id = randomUUID();
  await tx(async (c) => {
    // Locking the business row keeps two simultaneous requests from slipping past the plan limit.
    await exec("SELECT id FROM businesses WHERE id = ? FOR UPDATE", [bid], c);
    const plan = await one(
      "SELECT COALESCE(p.max_branches, 1) AS max FROM businesses b LEFT JOIN plans p ON p.id = b.plan_id WHERE b.id = ?",
      [bid], c,
    );
    const count = await one("SELECT COUNT(*) AS n FROM branches WHERE business_id = ?", [bid], c);
    const max = Number(plan?.["max"] ?? 1);
    if (Number(count?.["n"] ?? 0) >= max) throw new HttpError(400, `Your plan allows ${max} branch(es). Upgrade your plan to add more.`);
    await exec("INSERT INTO branches (id, business_id, name, city, address, phone, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)", [
      id, bid, b.name, b.city || null, b.address || null, b.phone || null, b.is_active ? 1 : 0,
    ], c);
  });
  res.status(201).json({ id });
});

businessRouter.patch("/branches/:id", async (req, res) => {
  const existing = await loadRow("branches", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  const b = parse(branchBody, req.body);
  await updateById("branches", existing["id"], { name: b.name, city: b.city || null, address: b.address || null, phone: b.phone || null, is_active: b.is_active });
  res.json({ ok: true });
});

businessRouter.delete("/branches/:id", async (req, res) => {
  const existing = await loadRow("branches", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  await exec("DELETE FROM branches WHERE id = ?", [existing["id"]]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- tables, rooms and QR codes

const unitBody = z.object({
  kind: z.enum(["table", "room"]),
  label: z.string().trim().min(1).max(60),
  branch_id: z.string().uuid(),
  category: z.string().trim().max(60).nullable().optional(),
  price: z.number().min(0).max(999999999).default(0),
  capacity: z.number().int().min(1).max(10000),
  status: z.enum(["available", "occupied", "reserved", "cleaning", "maintenance", "out_of_service"]),
});

async function assertUnitKind(bid: string, kind: string) {
  if (kind !== "room") return;
  const b = await one("SELECT category FROM businesses WHERE id = ?", [bid]);
  if (!isLodging(String(b?.["category"] ?? ""))) throw new HttpError(400, "Rooms are only available for hotels, resorts, lodges and guest houses.");
}

async function assertBranchOf(branchId: string, bid: string) {
  const branch = await one("SELECT business_id FROM branches WHERE id = ?", [branchId]);
  if (branch?.["business_id"] !== bid) throw new HttpError(400, "That branch does not belong to this business.");
}

const newQrToken = () => randomUUID().replace(/-/g, "");

businessRouter.post("/businesses/:bid/units", async (req, res) => {
  const bid = bidOf(req);
  await assertManager(me(req), bid);
  const u = parse(unitBody, req.body);
  await assertUnitKind(bid, u.kind);
  await assertBranchOf(u.branch_id, bid);
  const id = randomUUID();
  await exec(
    "INSERT INTO units (id, business_id, branch_id, kind, label, category, capacity, price, status, qr_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, bid, u.branch_id, u.kind, u.label, u.category || null, u.capacity, u.price, u.status, newQrToken()],
  );
  res.status(201).json({ id });
});

businessRouter.patch("/units/:id", async (req, res) => {
  const existing = await loadRow("units", idOf(req));
  const bid = existing["business_id"] as string;
  await assertManager(me(req), bid);
  const body = parse(
    unitBody.partial().extend({ qr_active: z.boolean().optional(), regenerate_qr: z.boolean().optional() }),
    req.body,
  );
  if (body.kind) await assertUnitKind(bid, body.kind);
  if (body.branch_id) await assertBranchOf(body.branch_id, bid);
  const { regenerate_qr, ...rest } = body;
  const patch: Record<string, unknown> = { ...rest };
  if (rest.category !== undefined) patch["category"] = rest.category || null;
  if (regenerate_qr) Object.assign(patch, { qr_token: newQrToken(), qr_scans: 0, qr_active: true });
  await updateById("units", existing["id"], patch);
  res.json({ ok: true });
});

businessRouter.delete("/units/:id", async (req, res) => {
  const existing = await loadRow("units", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  await exec("DELETE FROM units WHERE id = ?", [existing["id"]]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- menu

businessRouter.post("/businesses/:bid/menu-categories", async (req, res) => {
  const bid = bidOf(req);
  await assertManager(me(req), bid);
  const { name } = parse(z.object({ name: z.string().trim().min(1).max(120) }), req.body);
  const id = randomUUID();
  const last = await one("SELECT COALESCE(MAX(sort_order), 0) AS n FROM menu_categories WHERE business_id = ?", [bid]);
  await exec("INSERT INTO menu_categories (id, business_id, name, sort_order) VALUES (?, ?, ?, ?)", [id, bid, name, Number(last?.["n"] ?? 0) + 1]);
  res.status(201).json({ id });
});

businessRouter.patch("/menu-categories/:id", async (req, res) => {
  const existing = await loadRow("menu_categories", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  const { name } = parse(z.object({ name: z.string().trim().min(1).max(120) }), req.body);
  await exec("UPDATE menu_categories SET name = ? WHERE id = ?", [name, existing["id"]]);
  res.json({ ok: true });
});

async function removeImageFile(url: string | null | undefined) {
  if (!url?.startsWith("/uploads/")) return;
  const file = path.resolve(config.uploadDir, url.slice("/uploads/".length));
  if (file.startsWith(config.uploadDir + path.sep)) await fs.rm(file, { force: true });
}

businessRouter.delete("/menu-categories/:id", async (req, res) => {
  const existing = await loadRow("menu_categories", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  const items = await query("SELECT image_url FROM menu_items WHERE category_id = ?", [existing["id"]]);
  await exec("DELETE FROM menu_categories WHERE id = ?", [existing["id"]]);
  await Promise.all(items.map((i) => removeImageFile(i["image_url"])));
  res.json({ ok: true });
});

const itemBody = z.object({
  category_id: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(""),
  price: z.number().min(0).max(999999999),
  is_available: z.boolean().default(true),
});

async function assertCategoryOf(categoryId: string, bid: string) {
  const c = await one("SELECT business_id FROM menu_categories WHERE id = ?", [categoryId]);
  if (c?.["business_id"] !== bid) throw new HttpError(400, "That category does not belong to this business.");
}

businessRouter.post("/businesses/:bid/menu-items", async (req, res) => {
  const bid = bidOf(req);
  await assertManager(me(req), bid);
  const i = parse(itemBody, req.body);
  await assertCategoryOf(i.category_id, bid);
  const id = randomUUID();
  await exec("INSERT INTO menu_items (id, business_id, category_id, name, description, price, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    id, bid, i.category_id, i.name, i.description, i.price, i.is_available ? 1 : 0,
  ]);
  res.status(201).json({ id });
});

businessRouter.patch("/menu-items/:id", async (req, res) => {
  const existing = await loadRow("menu_items", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  const i = parse(itemBody.partial(), req.body);
  if (i.category_id) await assertCategoryOf(i.category_id, existing["business_id"]);
  await updateById("menu_items", existing["id"], i);
  res.json({ ok: true });
});

businessRouter.delete("/menu-items/:id", async (req, res) => {
  const existing = await loadRow("menu_items", idOf(req));
  await assertManager(me(req), existing["business_id"]);
  await exec("DELETE FROM menu_items WHERE id = ?", [existing["id"]]);
  await removeImageFile(existing["image_url"]);
  res.json({ ok: true });
});

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in IMAGE_TYPES),
});

businessRouter.post("/menu-items/:id/image", upload.single("photo"), async (req, res) => {
  const existing = await loadRow("menu_items", idOf(req));
  const bid = existing["business_id"] as string;
  await assertManager(me(req), bid);
  const file = req.file;
  if (!file) throw new HttpError(400, "Choose a JPG, PNG, WebP or GIF photo up to 5 MB.");
  const ext = IMAGE_TYPES[file.mimetype] ?? "jpg";
  const relative = `menu-images/${bid}/${existing["id"]}-${Date.now()}.${ext}`;
  const target = path.join(config.uploadDir, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, file.buffer);
  const url = `/uploads/${relative}`;
  await exec("UPDATE menu_items SET image_url = ? WHERE id = ?", [url, existing["id"]]);
  await removeImageFile(existing["image_url"]);
  res.json({ image_url: url });
});

// ---------------------------------------------------------------- team

const staffRole = z.enum(STAFF_ROLE_VALUES);
const username = z.string().trim().min(3).max(30);

businessRouter.post("/businesses/:bid/employees", async (req, res) => {
  const bid = bidOf(req);
  const user = me(req);
  await assertManager(user, bid);
  const b = parse(
    z.object({
      username, password: passwordSchema, displayName: z.string().trim().min(2).max(80), role: staffRole,
      branchId: z.string().uuid().nullable().default(null),
    }),
    req.body,
  );
  const name = normalizeUsername(b.username);
  const email = name ? loginEmail(name) : null;
  if (!name || !email) throw new HttpError(400, "Usernames use 3–30 letters, numbers, dots, dashes or underscores.");
  if (b.branchId) await assertBranchOf(b.branchId, bid);
  const userId = randomUUID();
  const passwordHash = await bcrypt.hash(b.password, 11);
  try {
    await tx(async (c) => {
      await exec("INSERT INTO users (id, email, password_hash, full_name, username) VALUES (?, ?, ?, ?, ?)", [userId, email, passwordHash, b.displayName, name], c);
      await exec(
        "INSERT INTO business_members (id, business_id, user_id, role, branch_id, display_name, login_name) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [randomUUID(), bid, userId, b.role, b.branchId, b.displayName, name], c,
      );
      await logActivity({ actorId: user.id, businessId: bid, action: "employee_added", details: `${b.displayName} (${name}) added as ${b.role}` }, c);
    });
  } catch (e) {
    if (isDuplicate(e)) throw new HttpError(409, "That username is already taken.");
    throw e;
  }
  res.status(201).json({ ok: true });
});

businessRouter.patch("/employees/:id", async (req, res) => {
  const user = me(req);
  const member = await loadRow("business_members", idOf(req));
  const caller = await assertManager(user, member["business_id"]);
  const b = parse(
    z.object({
      displayName: z.string().trim().min(2).max(80).optional(), role: staffRole.optional(),
      branchId: z.string().uuid().nullable().optional(), isActive: z.boolean().optional(), password: passwordSchema.optional(),
    }),
    req.body,
  );
  if (member["role"] === "owner") throw new HttpError(400, "The owner account cannot be changed here.");
  if (member["user_id"] === user.id) throw new HttpError(400, "You cannot change your own access.");
  if (caller.role === "branch_manager" && MANAGER_ROLES.includes(member["role"])) throw new HttpError(403, "Only the owner or an administrator can change this account.");
  if (caller.role === "branch_manager" && b.role && MANAGER_ROLES.includes(b.role)) throw new HttpError(403, "Only the owner or an administrator can give this role.");
  if (b.branchId) await assertBranchOf(b.branchId, member["business_id"]);
  await tx(async (c) => {
    if (b.password) {
      await exec("UPDATE users SET password_hash = ?, password_changed_at = NOW(3) WHERE id = ?", [await bcrypt.hash(b.password, 11), member["user_id"]], c);
    }
    await updateById("business_members", member["id"], {
      display_name: b.displayName, role: b.role, branch_id: b.branchId, is_active: b.isActive,
    }, c);
    if (b.displayName) await exec("UPDATE users SET full_name = ? WHERE id = ?", [b.displayName, member["user_id"]], c);
    await logActivity({ actorId: user.id, businessId: member["business_id"], action: "employee_updated", details: `${member["display_name"]} updated` }, c);
  });
  res.json({ ok: true });
});

