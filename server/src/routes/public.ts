import { randomUUID } from "node:crypto";

import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { optionalAuth } from "../auth.js";
import { isPlatformStaff } from "../access.js";
import { config } from "../config.js";
import { exec, one, query, tx, type Row } from "../db.js";
import { isLodging, isOpenForCustomers, priceOrder, SERVICE_TYPES } from "../domain.js";
import { HttpError, parse } from "../http.js";
import { sendMail } from "../mailer.js";
import { notify } from "../notify.js";
import { nextReference, plansFrom } from "../util.js";

export const publicRouter = Router();

const guestLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.isProd ? 40 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please wait a moment and try again." },
});

const token = z.string().trim().min(8).max(64).regex(/^[a-zA-Z0-9-]+$/);

/** Plans: guests and businesses see active plans; platform staff see all of them. */
publicRouter.get("/plans", optionalAuth, async (req, res) => {
  const all = req.user && isPlatformStaff(req.user);
  const rows = await query(`SELECT * FROM plans ${all ? "" : "WHERE is_active"} ORDER BY sort_order, price_monthly`);
  res.json(plansFrom(rows));
});

type Found = { unit: Row | null; business: Row };

async function resolveToken(t: string): Promise<Found | null> {
  const unit = await one("SELECT id, label, kind, branch_id, business_id, qr_active, qr_scans FROM units WHERE qr_token = ?", [t]);
  const cols = "id, name, category, description, phone, email, city, address, currency, status, subscription_expires_at";
  const business = unit
    ? await one(`SELECT ${cols} FROM businesses WHERE id = ?`, [unit["business_id"]])
    : await one(`SELECT ${cols} FROM businesses WHERE qr_token = ?`, [t]);
  if (!business) return null;
  if (unit && !unit["qr_active"]) return null;
  return { unit, business };
}

const unitLabel = (u: Row) => `${u["kind"] === "room" ? "Room" : "Table"} ${u["label"]}`;

publicRouter.get("/public/menu/:token", guestLimiter, async (req, res) => {
  const found = await resolveToken(parse(token, req.params["token"]));
  if (!found) throw new HttpError(404, "This QR code is not active.");
  const { unit, business } = found;
  if (unit) await exec("UPDATE units SET qr_scans = qr_scans + 1 WHERE id = ?", [unit["id"]]);
  const [categories, items] = await Promise.all([
    query("SELECT id, name FROM menu_categories WHERE business_id = ? ORDER BY sort_order, name", [business["id"]]),
    query("SELECT id, category_id, name, description, price, image_url FROM menu_items WHERE business_id = ? AND is_available ORDER BY name", [business["id"]]),
  ]);
  res.json({
    business: {
      name: business["name"], category: business["category"], description: business["description"], phone: business["phone"],
      email: business["email"], city: business["city"], address: business["address"], currency: business["currency"],
      open: isOpenForCustomers(business as { status: string; subscription_expires_at: Date | null }),
      lodging: isLodging(business["category"]),
    },
    unit: unit ? { label: unit["label"], kind: unit["kind"] } : null,
    categories: categories
      .map((c) => ({
        id: c["id"],
        name: c["name"],
        items: items
          .filter((i) => i["category_id"] === c["id"])
          .map((i) => ({ id: i["id"], name: i["name"], description: i["description"], price: Number(i["price"]), image_url: i["image_url"] })),
      }))
      .filter((c) => c.items.length > 0),
    serviceTypes: [...SERVICE_TYPES],
  });
});

const orderSchema = z.object({
  token,
  items: z.array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(99) })).min(1).max(60),
  customerName: z.string().trim().max(80).default(""),
  note: z.string().trim().max(500).default(""),
});

// Guests are not signed in, so failures are reported as { ok: false, error } like the original app did.
publicRouter.post("/public/orders", guestLimiter, async (req, res) => {
  const input = parse(orderSchema, req.body);
  const found = await resolveToken(input.token);
  if (!found) return void res.json({ ok: false, error: "This QR code is no longer active. Please ask a member of staff." });
  const { unit, business } = found;
  if (!unit) return void res.json({ ok: false, error: "Scan the QR code on your table or in your room to order." });
  if (!isOpenForCustomers(business as { status: string; subscription_expires_at: Date | null }))
    return void res.json({ ok: false, error: `${business["name"]} is not taking orders here right now.` });

  const ids = [...new Set(input.items.map((i) => i.id))];
  const menu = await query("SELECT id, name, price FROM menu_items WHERE business_id = ? AND is_available AND id IN (?)", [business["id"], ids]);
  let priced;
  try {
    priced = priceOrder(input.items, menu.map((m) => ({ id: m["id"], name: m["name"], price: Number(m["price"]) })));
  } catch (e) {
    return void res.json({ ok: false, error: e instanceof Error ? e.message : "Your order could not be placed." });
  }

  const out = await tx(async (c) => {
    const id = randomUUID();
    const trackingToken = randomUUID();
    const reference = await nextReference("order_ref", "ORD", c);
    const label = unitLabel(unit);
    await exec(
      `INSERT INTO orders (id, business_id, branch_id, unit_id, unit_label, reference, customer_name, note, total, tracking_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, business["id"], unit["branch_id"], unit["id"], label, reference, input.customerName || null, input.note || null, priced.total, trackingToken],
      c,
    );
    for (const i of priced.items) {
      await exec(
        "INSERT INTO order_items (id, order_id, business_id, menu_item_id, name, unit_price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [randomUUID(), id, business["id"], i.menu_item_id, i.name, i.unit_price, i.quantity],
        c,
      );
    }
    if (unit["kind"] === "table") await exec("UPDATE units SET status = 'occupied' WHERE id = ? AND status = 'available'", [unit["id"]], c);
    await notify.order(business["id"], { reference, unit_label: label, total: priced.total }, null, c);
    return { trackingToken, reference };
  });
  res.json({ ok: true, ...out });
});

publicRouter.post("/public/requests", guestLimiter, async (req, res) => {
  const input = parse(z.object({ token, serviceType: z.string().trim().min(2).max(60), note: z.string().trim().max(500).default("") }), req.body);
  const found = await resolveToken(input.token);
  if (!found?.unit) return void res.json({ ok: false, error: "This QR code is no longer active. Please contact reception." });
  const { unit, business } = found;
  if (!isOpenForCustomers(business as { status: string; subscription_expires_at: Date | null }))
    return void res.json({ ok: false, error: `${business["name"]} is not taking requests here right now.` });
  const out = await tx(async (c) => {
    const trackingToken = randomUUID();
    const reference = await nextReference("request_ref", "SR", c);
    const label = unitLabel(unit);
    await exec(
      `INSERT INTO service_requests (id, business_id, branch_id, unit_id, unit_label, reference, service_type, note, tracking_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), business["id"], unit["branch_id"], unit["id"], label, reference, input.serviceType, input.note || null, trackingToken],
      c,
    );
    await notify.request(business["id"], { reference, service_type: input.serviceType, unit_label: label }, null, c);
    return { trackingToken, reference };
  });
  res.json({ ok: true, ...out });
});

publicRouter.get("/public/track/:token", guestLimiter, async (req, res) => {
  const t = parse(z.string().uuid(), req.params["token"]);
  const order = await one(
    "SELECT id, reference, status, unit_label, total, created_at, updated_at, business_id FROM orders WHERE tracking_token = ?",
    [t],
  );
  const request = order
    ? null
    : await one(
        "SELECT reference, status, unit_label, service_type, note, created_at, updated_at, business_id FROM service_requests WHERE tracking_token = ?",
        [t],
      );
  const row = order ?? request;
  if (!row) throw new HttpError(404, "Not found.");
  const business = await one("SELECT name, currency, phone FROM businesses WHERE id = ?", [row["business_id"]]);
  const base = {
    reference: row["reference"], status: row["status"], unitLabel: row["unit_label"], createdAt: row["created_at"], updatedAt: row["updated_at"],
    businessName: business?.["name"] ?? "", currency: business?.["currency"] ?? "RWF", phone: business?.["phone"] ?? null,
  };
  if (order) {
    const items = await query("SELECT name, quantity, unit_price FROM order_items WHERE order_id = ?", [order["id"]]);
    return void res.json({
      ...base, kind: "order", total: Number(order["total"]), title: "Your order",
      items: items.map((i) => ({ name: i["name"], quantity: i["quantity"], unitPrice: Number(i["unit_price"]) })),
    });
  }
  res.json({ ...base, kind: "request", total: 0, title: request?.["service_type"] ?? "Service request", items: [] });
});

publicRouter.post("/public/feedback", guestLimiter, async (req, res) => {
  const input = parse(
    z.object({
      token,
      kind: z.enum(["food", "service", "complaint"]),
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).default(""),
      name: z.string().trim().max(80).default(""),
    }),
    req.body,
  );
  const found = await resolveToken(input.token);
  if (!found) return void res.json({ ok: false, error: "This QR code is no longer active." });
  const { unit, business } = found;
  await tx(async (c) => {
    await exec(
      "INSERT INTO feedback (id, business_id, unit_label, kind, rating, comment, customer_name) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [randomUUID(), business["id"], unit ? unitLabel(unit) : "", input.kind, input.rating, input.comment, input.name || null],
      c,
    );
    await notify.feedback(business["id"], input, c);
  });
  res.json({ ok: true });
});

publicRouter.post("/public/contact", guestLimiter, async (req, res) => {
  const input = parse(
    z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(200),
      subject: z.string().trim().max(150).default(""),
      message: z.string().trim().min(5).max(3000),
      trap: z.string().max(200).default(""),
    }),
    req.body,
  );
  // A filled-in hidden field means a bot. Pretend it worked, store nothing.
  if (input.trap) return void res.json({ ok: true });
  await tx(async (c) => {
    await exec("INSERT INTO contact_messages (id, name, email, subject, message) VALUES (?, ?, ?, ?, ?)", [
      randomUUID(), input.name, input.email, input.subject, input.message,
    ], c);
    await notify.contact(input, c);
  });
  if (config.contactNotifyEmail) {
    void sendMail({
      to: config.contactNotifyEmail,
      replyTo: input.email,
      subject: "New Scamenu contact message",
      text: `Name: ${input.name}\nEmail: ${input.email}\nSubject: ${input.subject || "—"}\n\n${input.message}`,
    });
  }
  res.json({ ok: true });
});
