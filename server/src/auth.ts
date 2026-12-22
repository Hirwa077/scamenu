import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { config } from "./config.js";
import { one, query } from "./db.js";
import { HttpError } from "./http.js";

export type AuthUser = { id: string; email: string; roles: string[] };

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export function signToken(userId: string): string {
  return jwt.sign({}, config.jwtSecret, { subject: userId, expiresIn: config.jwtExpiresIn as jwt.SignOptions["expiresIn"] });
}

async function userFromRequest(req: Request): Promise<AuthUser | null> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  let payload: jwt.JwtPayload;
  try {
    const decoded = jwt.verify(header.slice(7), config.jwtSecret);
    if (typeof decoded === "string") return null;
    payload = decoded;
  } catch {
    return null;
  }
  if (!payload.sub) return null;
  const user = await one<{ id: string; email: string; password_changed_at: Date | null }>(
    "SELECT id, email, password_changed_at FROM users WHERE id = ?",
    [payload.sub],
  );
  if (!user) return null;
  // A password change signs every older session out.
  if (user.password_changed_at && payload.iat && payload.iat < Math.floor(user.password_changed_at.getTime() / 1000)) return null;
  const roles = (await query<{ role: string }>("SELECT role FROM user_roles WHERE user_id = ?", [user.id])).map((r) => r.role);
  return { id: user.id, email: user.email, roles };
}

/** Attaches req.user when a valid token is sent, and carries on either way. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  req.user = (await userFromRequest(req)) ?? undefined;
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  req.user = user;
  next();
}

export function me(req: Request): AuthUser {
  if (!req.user) throw new HttpError(401, "Please sign in to continue.");
  return req.user;
}
