import { createHash, randomBytes, randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { me, requireAuth, signToken } from "../auth.js";
import { config } from "../config.js";
import { exec, isDuplicate, one, tx } from "../db.js";
import { CATEGORY_VALUES, isWeakPassword, loginEmail } from "../domain.js";
import { HttpError, parse } from "../http.js";
import { sendMail } from "../mailer.js";
import { logActivity, notify } from "../notify.js";

export const authRouter = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isProd ? 30 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait a few minutes and try again." },
});

export const passwordSchema = z
  .string()
  .min(8, "The password must be at least 8 characters.")
  .max(72, "The password is too long.")
  .refine((p) => !isWeakPassword(p), "That password is too easy to guess. Please choose a stronger one.");

const hash = (password: string) => bcrypt.hash(password, 11);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const clip = (s: string | undefined, n: number) => (s ?? "").trim().slice(0, n);
const orNull = (s: string | undefined, n: number) => clip(s, n) || null;

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
  password: passwordSchema,
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).default(""),
  businessName: z.string().trim().min(2).max(120),
  category: z.enum(CATEGORY_VALUES).default("other"),
  description: z.string().trim().max(1000).default(""),
  country: z.string().trim().max(80).default(""),
  city: z.string().trim().max(80).default(""),
  address: z.string().trim().max(200).default(""),
  website: z.string().trim().max(200).default(""),
  registrationNumber: z.string().trim().max(80).default(""),
  planId: z.string().optional(),
});

/** Creates the owner account, the business (awaiting approval), its first branch and the log entry. */
authRouter.post("/register", limiter, async (req, res) => {
  const b = parse(registerSchema, req.body);
  const userId = randomUUID();
  const passwordHash = await hash(b.password);
  try {
    await tx(async (c) => {
      let planId: string | null = null;
      if (b.planId) {
        const plan = await one("SELECT id FROM plans WHERE id = ? AND is_active", [b.planId], c);
        planId = plan ? b.planId : null;
      }
      await exec(
        "INSERT INTO users (id, email, password_hash, full_name, phone) VALUES (?, ?, ?, ?, ?)",
        [userId, b.email, passwordHash, b.fullName, orNull(b.phone, 40)],
        c,
      );
      const businessId = randomUUID();
      await exec(
        `INSERT INTO businesses (id, name, category, description, email, phone, country, city, address, website, registration_number,
                                 owner_id, plan_id, status, qr_token)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          businessId, b.businessName, b.category, b.description, b.email, orNull(b.phone, 40), orNull(b.country, 80), orNull(b.city, 80),
          orNull(b.address, 200), orNull(b.website, 200), orNull(b.registrationNumber, 80), userId, planId, randomUUID().replace(/-/g, ""),
        ],
        c,
      );
      await exec(
        "INSERT INTO business_members (id, business_id, user_id, role, display_name, login_name) VALUES (?, ?, ?, 'owner', ?, ?)",
        [randomUUID(), businessId, userId, b.fullName || "Owner", b.email],
        c,
      );
      await exec(
        "INSERT INTO branches (id, business_id, name, city, address, phone) VALUES (?, ?, 'Main branch', ?, ?, ?)",
        [randomUUID(), businessId, orNull(b.city, 80), orNull(b.address, 200), orNull(b.phone, 40)],
        c,
      );
      await logActivity({ actorId: userId, businessId, action: "business_registered", details: `${b.businessName} registered and is awaiting approval` }, c);
      await notify.businessRegistered({ id: businessId, name: b.businessName }, userId, c);
    });
  } catch (e) {
    if (isDuplicate(e)) throw new HttpError(409, "An account with this email already exists. Sign in instead.");
    throw e;
  }
  res.status(201).json({ token: signToken(userId) });
});

const loginSchema = z.object({ identifier: z.string().trim().min(1).max(255), password: z.string().min(1).max(200) });

authRouter.post("/login", limiter, async (req, res) => {
  const { identifier, password } = parse(loginSchema, req.body);
  const email = loginEmail(identifier);
  const user = email ? await one<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", [email]) : null;
  // Compare even when the account is unknown so the response time does not reveal which usernames exist.
  const ok = await bcrypt.compare(password, user?.password_hash ?? "$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid.");
  if (!user || !ok) throw new HttpError(401, "That username or password is not correct.");
  res.json({ token: signToken(user.id) });
});

/** Everything the website needs to know about the signed-in person in one call. */
authRouter.get("/me", requireAuth, async (req, res) => {
  const user = me(req);
  const profile = await one(
    "SELECT id, email, full_name, username, phone, created_at FROM users WHERE id = ?",
    [user.id],
  );
  const member = await one(
    `SELECT m.id, m.role, m.branch_id, m.display_name, m.is_active, m.business_id
     FROM business_members m WHERE m.user_id = ? AND m.is_active ORDER BY m.created_at LIMIT 1`,
    [user.id],
  );
  const business = member ? await one("SELECT * FROM businesses WHERE id = ?", [member["business_id"]]) : null;
  res.json({ user: profile, roles: user.roles, member: member && business ? { ...member, business } : null });
});

authRouter.patch("/profile", requireAuth, async (req, res) => {
  const body = parse(z.object({ full_name: z.string().trim().max(120).nullable(), phone: z.string().trim().max(40).nullable() }), req.body);
  await exec("UPDATE users SET full_name = ?, phone = ? WHERE id = ?", [body.full_name || null, body.phone || null, me(req).id]);
  res.json({ ok: true });
});

authRouter.post("/change-password", requireAuth, limiter, async (req, res) => {
  const body = parse(z.object({ current: z.string().min(1).max(200), password: passwordSchema }), req.body);
  const user = me(req);
  const row = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [user.id]);
  if (!row || !(await bcrypt.compare(body.current, row.password_hash))) throw new HttpError(400, "Your current password is not correct.");
  await exec("UPDATE users SET password_hash = ?, password_changed_at = NOW(3) WHERE id = ?", [await hash(body.password), user.id]);
  // Older sessions stop working, so hand back a fresh token.
  res.json({ token: signToken(user.id) });
});

authRouter.post("/forgot", limiter, async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email().max(200) }), req.body);
  const user = await one<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
  if (user) {
    const token = randomBytes(32).toString("hex");
    await exec("INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(3), INTERVAL 1 HOUR))", [
      randomUUID(), user.id, sha256(token),
    ]);
    await sendMail({
      to: email,
      subject: "Reset your Scamenu password",
      text: `Open this link to choose a new password. It works for one hour.\n\n${config.clientUrl}/reset-password?token=${token}\n\nIf you did not ask for this, you can ignore this email.`,
    });
  }
  // Same answer whether or not the account exists.
  res.json({ ok: true });
});

authRouter.post("/reset", limiter, async (req, res) => {
  const body = parse(z.object({ token: z.string().min(20).max(200), password: passwordSchema }), req.body);
  const row = await one<{ id: string; user_id: string }>(
    "SELECT id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW(3)",
    [sha256(body.token)],
  );
  if (!row) throw new HttpError(400, "This reset link is no longer valid. Request a new one from the sign-in page.");
  const passwordHash = await hash(body.password);
  await tx(async (c) => {
    await exec("UPDATE users SET password_hash = ?, password_changed_at = NOW(3) WHERE id = ?", [passwordHash, row.user_id], c);
    await exec("UPDATE password_resets SET used_at = NOW(3) WHERE user_id = ? AND used_at IS NULL", [row.user_id], c);
  });
  res.json({ token: signToken(row.user_id) });
});
