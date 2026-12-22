// Pure business rules shared with the website (kept in sync with client/src/lib/domain.ts).

export const USERNAME_DOMAIN = "users.scamenu.app";
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function normalizeUsername(input: string): string | null {
  const u = input.trim().toLowerCase();
  return USERNAME_RE.test(u) ? u : null;
}

export function loginEmail(identifier: string): string | null {
  const id = identifier.trim().toLowerCase();
  if (id.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id) ? id : null;
  const u = normalizeUsername(id);
  return u ? `${u}@${USERNAME_DOMAIN}` : null;
}

export const LODGING = ["hotel", "resort", "lodge", "guest_house"];
export const isLodging = (category: string) => LODGING.includes(category);
export const MANAGER_ROLES = ["owner", "admin", "branch_manager"];

export const CATEGORY_VALUES = ["restaurant", "hotel", "cafe", "bar", "resort", "lodge", "guest_house", "other"] as const;
export const STAFF_ROLE_VALUES = [
  "admin", "branch_manager", "accountant", "cashier", "receptionist", "kitchen_manager", "kitchen_staff", "waiter",
  "housekeeping", "room_service", "inventory_manager",
] as const;
export const SERVICE_TYPES = [
  "Breakfast", "Lunch", "Dinner", "Drinks", "Snacks", "Extra towels", "Additional bedsheets", "Toiletries", "Room cleaning",
  "Laundry", "Maintenance", "Reception assistance",
] as const;

export type SubscriptionState = "none" | "active" | "expiring" | "expired";

export function subscriptionState(expiresAt: Date | string | null | undefined, now: Date = new Date()): SubscriptionState {
  if (!expiresAt) return "none";
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return "expired";
  return ms <= 7 * 24 * 60 * 60 * 1000 ? "expiring" : "active";
}

/** Customers can order only from an approved business whose subscription has not run out. */
export function isOpenForCustomers(b: { status: string; subscription_expires_at: Date | string | null }, now: Date = new Date()): boolean {
  return b.status === "active" && subscriptionState(b.subscription_expires_at, now) !== "expired";
}

export type CartLine = { id: string; quantity: number };
export type PricedItem = { id: string; name: string; price: number };

/** Prices always come from the stored menu, never from the customer's phone. */
export function priceOrder(lines: CartLine[], menu: PricedItem[]) {
  const byId = new Map(menu.map((m) => [m.id, m]));
  const merged = new Map<string, number>();
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1) throw new Error("Invalid quantity");
    merged.set(l.id, (merged.get(l.id) ?? 0) + l.quantity);
  }
  const items = [...merged.entries()].map(([id, quantity]) => {
    const m = byId.get(id);
    if (!m) throw new Error("One of the items is no longer available");
    if (quantity > 99) throw new Error("Too many of one item");
    return { menu_item_id: id, name: m.name, unit_price: m.price, quantity };
  });
  if (items.length === 0) throw new Error("Your cart is empty");
  const total = Math.round(items.reduce((s, i) => s + i.unit_price * i.quantity, 0) * 100) / 100;
  return { items, total };
}

const WEAK = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "qwertyuiop", "iloveyou",
  "11111111", "00000000", "abc12345", "letmein1", "welcome1", "admin123", "admin1234", "passw0rd", "scamenu123",
]);
export const isWeakPassword = (p: string) => WEAK.has(p.toLowerCase()) || /^(.)\1+$/.test(p);
