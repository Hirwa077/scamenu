export type {
  Branch, Business, Feedback, Member, MenuCategory, MenuItem, Order, OrderItem, Plan, Reservation, ServiceRequest, Unit,
} from "./types";

/** Sign-in names without an "@" are usernames and map to a fixed internal address. */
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

export function displayLogin(email: string | null | undefined): string {
  if (!email) return "";
  return email.endsWith(`@${USERNAME_DOMAIN}`) ? email.slice(0, -USERNAME_DOMAIN.length - 1) : email;
}

export const CATEGORIES = [
  { value: "restaurant", label: "Restaurant" },
  { value: "hotel", label: "Hotel" },
  { value: "cafe", label: "Cafe" },
  { value: "bar", label: "Bar" },
  { value: "resort", label: "Resort" },
  { value: "lodge", label: "Lodge" },
  { value: "guest_house", label: "Guest house" },
  { value: "other", label: "Other hospitality business" },
] as const;

export const LODGING = ["hotel", "resort", "lodge", "guest_house"];
export const isLodging = (category: string) => LODGING.includes(category);

export const MANAGER_ROLES = ["owner", "admin", "branch_manager"];
export const STAFF_ROLES = [
  { value: "admin", label: "Business administrator" },
  { value: "branch_manager", label: "Branch manager" },
  { value: "accountant", label: "Accountant" },
  { value: "cashier", label: "Cashier" },
  { value: "receptionist", label: "Receptionist" },
  { value: "kitchen_manager", label: "Kitchen manager" },
  { value: "kitchen_staff", label: "Kitchen staff" },
  { value: "waiter", label: "Waiter / restaurant staff" },
  { value: "housekeeping", label: "Housekeeping staff" },
  { value: "room_service", label: "Room service staff" },
  { value: "inventory_manager", label: "Inventory manager" },
] as const;

export const ORDER_FLOW = ["pending", "confirmed", "preparing", "ready", "out_for_delivery", "completed"] as const;
export const REQUEST_FLOW = ["pending", "accepted", "in_progress", "completed"] as const;

export function nextStatus(flow: readonly string[], current: string): string | null {
  const i = flow.indexOf(current);
  if (i < 0 || i >= flow.length - 1) return null;
  return flow[i + 1] ?? null;
}

export const SERVICE_TYPES = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Drinks",
  "Snacks",
  "Extra towels",
  "Additional bedsheets",
  "Toiletries",
  "Room cleaning",
  "Laundry",
  "Maintenance",
  "Reception assistance",
] as const;

export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "bank", label: "Bank payment" },
  { value: "online", label: "Online payment" },
] as const;

const LABELS: Record<string, string> = {
  owner: "Owner",
  out_for_delivery: "Out for delivery",
  in_progress: "In progress",
  checked_in: "Checked in",
  out_of_service: "Out of service",
  guest_house: "Guest house",
  mobile_money: "Mobile Money",
  bank: "Bank payment",
  online: "Online payment",
  super_admin: "Super admin",
  support_admin: "Support admin",
};
for (const r of STAFF_ROLES) LABELS[r.value] = r.label;

export function label(value: string | null | undefined): string {
  if (!value) return "—";
  const known = LABELS[value];
  if (known) return known;
  const s = value.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function money(amount: number | string | null | undefined, currency = "RWF"): string {
  const n = Number(amount ?? 0);
  const digits = Number.isInteger(n) ? 0 : 2;
  return `${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: 2 })} ${currency}`;
}

export function fmtDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

export type SubscriptionState = "none" | "active" | "expiring" | "expired";

/** A business with no expiry date has no subscription yet; within 7 days of expiry it is "expiring". */
export function subscriptionState(expiresAt: string | null | undefined, now: Date = new Date()): SubscriptionState {
  if (!expiresAt) return "none";
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return "expired";
  return ms <= 7 * 24 * 60 * 60 * 1000 ? "expiring" : "active";
}

/** Customers can order only from an approved business whose subscription has not run out. */
export function isOpenForCustomers(
  b: { status: string; subscription_expires_at: string | null },
  now: Date = new Date(),
): boolean {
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

// ---------- notifications ----------
export type Portal = "admin" | "app";

/** The page a notification opens, which depends on which side of Scamenu the person works in. */
export function notificationTarget(kind: string, portal: Portal) {
  if (portal === "admin") {
    if (kind === "ticket") return "/admin/support" as const;
    if (kind === "contact") return "/admin/messages" as const;
    if (kind === "business") return "/admin/businesses" as const;
    return "/admin" as const;
  }
  if (kind === "order") return "/app/orders" as const;
  if (kind === "request") return "/app/requests" as const;
  if (kind === "feedback") return "/app/feedback" as const;
  if (kind === "payment") return "/app/subscription" as const;
  if (kind === "ticket") return "/app/support" as const;
  return "/app" as const;
}

export function timeAgo(value: string, now: Date = new Date()): string {
  const mins = Math.floor((now.getTime() - new Date(value).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days} d ago` : fmtDate(value);
}

// ---------- deleting business data ----------
/** Only the owner or an admin may erase a business's data. The database enforces the same rule. */
export const canDeleteBusinessData = (role: string) => role === "owner" || role === "admin";

export const DELETABLE_DATA = [
  { value: "orders", label: "Orders and service requests", hint: "Every order, its items and all guest requests." },
  { value: "reservations", label: "Reservations", hint: "All past and upcoming bookings." },
  { value: "feedback", label: "Guest feedback", hint: "Ratings, comments and your replies." },
  { value: "menu", label: "Menu", hint: "All categories, items and their photos." },
  { value: "units", label: "Tables, rooms and QR codes", hint: "Printed QR codes will stop working." },
] as const;
