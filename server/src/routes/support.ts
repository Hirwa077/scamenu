import { randomUUID } from "node:crypto";

import { Router } from "express";
import { z } from "zod";

import { assertManager, isManagerOf, isPlatformStaff, membershipOf } from "../access.js";
import { me, requireAuth } from "../auth.js";
import { exec, one, query, tx } from "../db.js";
import { forbidden, notFound, parse } from "../http.js";
import { notify } from "../notify.js";

export const supportRouter = Router();
supportRouter.use(requireAuth);

const uuid = z.string().uuid();

supportRouter.get("/businesses/:bid/tickets", async (req, res) => {
  const bid = parse(uuid, req.params["bid"]);
  const user = me(req);
  if (!isPlatformStaff(user)) await assertManager(user, bid);
  res.json(await query("SELECT * FROM support_tickets WHERE business_id = ? ORDER BY updated_at DESC, id LIMIT 200", [bid]));
});

supportRouter.post("/businesses/:bid/tickets", async (req, res) => {
  const bid = parse(uuid, req.params["bid"]);
  const user = me(req);
  const member = await assertManager(user, bid);
  const b = parse(
    z.object({
      subject: z.string().trim().min(1).max(200),
      category: z.enum(["general", "account", "billing", "technical", "other"]),
      message: z.string().trim().min(1).max(3000),
    }),
    req.body,
  );
  const business = await one("SELECT name FROM businesses WHERE id = ?", [bid]);
  const id = randomUUID();
  await tx(async (c) => {
    await exec("INSERT INTO support_tickets (id, business_id, created_by, subject, category) VALUES (?, ?, ?, ?, ?)", [id, bid, user.id, b.subject, b.category], c);
    await notify.ticket({ business_id: bid, subject: b.subject, business_name: business?.["name"] ?? null }, user.id, c);
    await exec(
      "INSERT INTO ticket_messages (id, ticket_id, business_id, author_id, author_name, is_staff, body) VALUES (?, ?, ?, ?, ?, 0, ?)",
      [randomUUID(), id, bid, user.id, member.display_name || business?.["name"] || "", b.message], c,
    );
  });
  res.status(201).json({ id });
});

/** A ticket may be opened by platform staff and by managers of its own business. */
async function loadTicket(req: { params: Record<string, string | string[] | undefined> }, user: ReturnType<typeof me>) {
  const ticket = await one("SELECT * FROM support_tickets WHERE id = ?", [parse(uuid, req.params["id"])]);
  if (!ticket) throw notFound("That ticket");
  if (!isPlatformStaff(user) && !(await isManagerOf(user, ticket["business_id"]))) throw forbidden();
  return ticket;
}

supportRouter.get("/tickets/:id/messages", async (req, res) => {
  const ticket = await loadTicket(req, me(req));
  res.json(await query("SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at LIMIT 500", [ticket["id"]]));
});

supportRouter.post("/tickets/:id/messages", async (req, res) => {
  const user = me(req);
  const ticket = await loadTicket(req, user);
  const { body } = parse(z.object({ body: z.string().trim().min(1).max(3000) }), req.body);
  const staff = isPlatformStaff(user);
  let name = "Scamenu support";
  if (!staff) {
    const m = await membershipOf(user.id, ticket["business_id"]);
    const b = await one("SELECT name FROM businesses WHERE id = ?", [ticket["business_id"]]);
    name = m?.display_name || b?.["name"] || "";
  }
  await tx(async (c) => {
    const earlier = await one("SELECT COUNT(*) AS n FROM ticket_messages WHERE ticket_id = ?", [ticket["id"]], c);
    await exec(
      "INSERT INTO ticket_messages (id, ticket_id, business_id, author_id, author_name, is_staff, body) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [randomUUID(), ticket["id"], ticket["business_id"], user.id, name, staff ? 1 : 0, body], c,
    );
    await exec("UPDATE support_tickets SET updated_at = NOW(3) WHERE id = ?", [ticket["id"]], c);
    await notify.ticketMessage({ business_id: ticket["business_id"], subject: ticket["subject"], body, is_staff: staff, first: Number(earlier?.["n"] ?? 0) === 0 }, user.id, c);
  });
  res.status(201).json({ ok: true });
});

supportRouter.patch("/tickets/:id", async (req, res) => {
  const ticket = await loadTicket(req, me(req));
  const { status } = parse(z.object({ status: z.enum(["open", "in_progress", "resolved", "closed"]) }), req.body);
  await exec("UPDATE support_tickets SET status = ? WHERE id = ?", [status, ticket["id"]]);
  res.json({ ok: true });
});
