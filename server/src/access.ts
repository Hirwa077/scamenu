// These checks replace the row-level-security policies of the original Supabase database.
import { one } from "./db.js";
import type { AuthUser } from "./auth.js";
import { forbidden, HttpError } from "./http.js";
import { MANAGER_ROLES } from "./domain.js";

export const isPlatformStaff = (u: AuthUser) => u.roles.length > 0;
export const isSuperAdmin = (u: AuthUser) => u.roles.includes("super_admin");

export type Membership = {
  id: string;
  role: string;
  is_active: boolean;
  branch_id: string | null;
  display_name: string;
  business_status: string;
  subscription_expires_at: Date | null;
};

export function membershipOf(userId: string, businessId: string): Promise<Membership | null> {
  return one<Membership>(
    `SELECT m.id, m.role, m.is_active, m.branch_id, m.display_name, b.status AS business_status, b.subscription_expires_at
     FROM business_members m JOIN businesses b ON b.id = m.business_id
     WHERE m.business_id = ? AND m.user_id = ?`,
    [businessId, userId],
  );
}

/** Active members of the business, and platform staff, may read its data. */
export async function assertCanRead(user: AuthUser, businessId: string): Promise<void> {
  if (isPlatformStaff(user)) return;
  const m = await membershipOf(user.id, businessId);
  if (!m?.is_active) throw forbidden();
}

/** Owners, admins and branch managers of a pending or active business. Returns their role. */
export async function assertManager(user: AuthUser, businessId: string): Promise<Membership> {
  const m = await membershipOf(user.id, businessId);
  if (!m || !m.is_active || !MANAGER_ROLES.includes(m.role) || !["pending", "active"].includes(m.business_status)) throw forbidden();
  return m;
}

export async function isManagerOf(user: AuthUser, businessId: string): Promise<boolean> {
  try {
    await assertManager(user, businessId);
    return true;
  } catch {
    return false;
  }
}

/** Any active member of an approved business whose subscription has not run out. */
export async function assertWorking(user: AuthUser, businessId: string): Promise<Membership> {
  const m = await membershipOf(user.id, businessId);
  if (!m || !m.is_active || m.business_status !== "active") throw forbidden();
  if (m.subscription_expires_at && m.subscription_expires_at.getTime() <= Date.now()) throw forbidden();
  return m;
}

export function assertSuper(user: AuthUser): void {
  if (!isSuperAdmin(user)) throw new HttpError(403, "Only the super admin can do this.");
}

export function assertStaff(user: AuthUser): void {
  if (!isPlatformStaff(user)) throw forbidden();
}
