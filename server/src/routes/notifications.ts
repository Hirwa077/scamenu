import { Router } from "express";
import { z } from "zod";

import { me, requireAuth } from "../auth.js";
import { exec, one, query } from "../db.js";
import { parse } from "../http.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get("/notifications", async (req, res) => {
  const id = me(req).id;
  const [items, unread] = await Promise.all([
    query("SELECT id, kind, title, body, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id LIMIT 30", [id]),
    one("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL", [id]),
  ]);
  res.json({ items, unread: Number(unread?.["n"] ?? 0) });
});

/** Marks one notification, or all of them when no id is given. */
notificationsRouter.post("/notifications/read", async (req, res) => {
  const { id } = parse(z.object({ id: z.string().uuid().optional() }), req.body ?? {});
  const user = me(req).id;
  if (id) await exec("UPDATE notifications SET read_at = NOW(3) WHERE user_id = ? AND id = ? AND read_at IS NULL", [user, id]);
  else await exec("UPDATE notifications SET read_at = NOW(3) WHERE user_id = ? AND read_at IS NULL", [user]);
  res.json({ ok: true });
});

notificationsRouter.delete("/notifications/:id", async (req, res) => {
  await exec("DELETE FROM notifications WHERE user_id = ? AND id = ?", [me(req).id, parse(z.string().uuid(), req.params["id"])]);
  res.json({ ok: true });
});
