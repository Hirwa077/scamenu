import { randomUUID } from "node:crypto";

import { exec, query, type Row } from "./db.js";

type Db = Parameters<typeof exec>[2];

/** Writes a line in the activity log. */
export async function logActivity(
  entry: { actorId: string | null; businessId: string | null; action: string; details?: string },
  db?: Db,
) {
  await exec(
    "INSERT INTO activity_logs (id, actor_id, business_id, action, details) VALUES (?, ?, ?, ?, ?)",
    [randomUUID(), entry.actorId, entry.businessId, entry.action, (entry.details ?? "").slice(0, 1000)],
    db,
  );
}

export const fmtAmount = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Notifies people. who: "staff" = every active member, "managers" = owner/admin/branch manager,
 * "platform" = platform admins. The person who caused the event is never told about it.
 */
export async function pushNotification(
  who: "staff" | "managers" | "platform",
  businessId: string | null,
  kind: "order" | "request" | "feedback" | "business" | "payment" | "ticket" | "contact",
  title: string,
  body: string,
  actorId: string | null = null,
  db?: Db,
) {
  let rows: Row[];
  if (who === "platform") {
    rows = await query("SELECT DISTINCT user_id FROM user_roles", [], db);
  } else {
    rows = await query(
      `SELECT DISTINCT user_id FROM business_members
       WHERE business_id = ? AND is_active ${who === "managers" ? "AND role IN ('owner','admin','branch_manager')" : ""}`,
      [businessId],
      db,
    );
  }
  const targets = rows.map((r) => r["user_id"] as string).filter((id) => id !== actorId);
  for (const userId of targets) {
    await exec(
      "INSERT INTO notifications (id, user_id, kind, title, body) VALUES (?, ?, ?, ?, ?)",
      [randomUUID(), userId, kind, title.slice(0, 140), (body ?? "").slice(0, 300)],
      db,
    );
  }
}

const initcap = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const notify = {
  order: (businessId: string, o: { reference: string; unit_label: string; total: number }, actor: string | null = null, db?: Db) =>
    pushNotification("staff", businessId, "order", `New order ${o.reference}`, `${o.unit_label ? `${o.unit_label} · ` : ""}Total ${fmtAmount(o.total)}`, actor, db),

  request: (businessId: string, r: { reference: string; service_type: string; unit_label: string }, actor: string | null = null, db?: Db) =>
    pushNotification("staff", businessId, "request", `New service request ${r.reference}`, `${initcap(r.service_type)}${r.unit_label ? ` · ${r.unit_label}` : ""}`, actor, db),

  feedback: (businessId: string, f: { kind: string; rating: number; comment: string }, db?: Db) =>
    pushNotification(
      "managers", businessId, "feedback",
      f.kind === "complaint" ? "New complaint from a guest" : "New guest feedback",
      `${f.rating} out of 5${f.comment ? ` · ${f.comment}` : ""}`, null, db,
    ),

  businessRegistered: (b: { id: string; name: string }, actor: string | null, db?: Db) =>
    pushNotification("platform", b.id, "business", "New business registered", `${b.name} is waiting for approval.`, actor, db),

  businessStatus: (b: { id: string; name: string; status: string }, actor: string | null, db?: Db) => {
    const title: Record<string, string> = {
      active: "Your business is approved",
      suspended: "Your business was suspended",
      deactivated: "Your business was deactivated",
    };
    const body: Record<string, string> = {
      active: `${b.name} is now active on Scamenu.`,
      pending: `${b.name} is waiting for approval.`,
    };
    return pushNotification(
      "managers", b.id, "business", title[b.status] ?? "Your business is awaiting approval",
      body[b.status] ?? "Contact the Scamenu team to find out why.", actor, db,
    );
  },

  payment: (businessId: string, p: { amount: number; currency: string; plan_name: string; period_end: Date }, actor: string | null, db?: Db) =>
    pushNotification(
      "managers", businessId, "payment", "Subscription payment recorded",
      `${fmtAmount(p.amount)} ${p.currency} · ${p.plan_name} until ${p.period_end.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}`,
      actor, db,
    ),

  ticket: (t: { business_id: string; subject: string; business_name: string | null }, actor: string | null, db?: Db) =>
    pushNotification("platform", t.business_id, "ticket", "New support ticket", `${t.subject}${t.business_name ? ` · ${t.business_name}` : ""}`, actor, db),

  ticketMessage: (m: { business_id: string; subject: string; body: string; is_staff: boolean; first: boolean }, actor: string | null, db?: Db) => {
    if (m.is_staff) return pushNotification("managers", m.business_id, "ticket", "Scamenu support replied", `${m.subject} · ${m.body}`, actor, db);
    if (!m.first) return pushNotification("platform", m.business_id, "ticket", "New reply on a support ticket", `${m.subject} · ${m.body}`, actor, db);
    return Promise.resolve();
  },

  contact: (c: { name: string; subject: string }, db?: Db) =>
    pushNotification("platform", null, "contact", "New contact message", `${c.name}${c.subject ? ` · ${c.subject}` : ""}`, null, db),
};
