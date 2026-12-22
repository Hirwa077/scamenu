// End-to-end check of the API. Needs the API running and a database with a super admin:
//   API=http://localhost:4000 ADMIN=boss@scamenu.test ADMIN_PASSWORD=... npm run smoke
import assert from "node:assert/strict";

const API = process.env["API"] ?? "http://localhost:4000";
const ADMIN = process.env["ADMIN"] ?? "boss@scamenu.test";
const ADMIN_PASSWORD = process.env["ADMIN_PASSWORD"] ?? "Sup3r-Secret-9";
const stamp = Date.now().toString(36);

type R = { status: number; body: any };
async function call(method: string, path: string, token?: string | null, body?: unknown): Promise<R> {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const ok = (r: R, msg: string) => assert.ok(r.status >= 200 && r.status < 300, `${msg}: ${r.status} ${JSON.stringify(r.body)}`);
const denied = (r: R, msg: string) => assert.ok([400, 401, 403, 404].includes(r.status), `${msg} should be refused but got ${r.status}`);
let passed = 0;
const step = (name: string) => { passed++; console.log(`✓ ${name}`); };

// --- sign in as the super admin
const admin = (await call("POST", "/auth/login", null, { identifier: ADMIN, password: ADMIN_PASSWORD })).body.token as string;
assert.ok(admin, "admin sign-in");
assert.equal((await call("POST", "/auth/login", null, { identifier: ADMIN, password: "wrong-password" })).status, 401);
step("login works, wrong password refused");

// --- a business registers
const plans = (await call("GET", "/plans")).body as any[];
assert.ok(plans.length >= 3);
const ownerEmail = `owner-${stamp}@hotel.test`;
const reg = await call("POST", "/auth/register", null, {
  email: ownerEmail, password: "Kigali-Hotel-77", fullName: "Olive Owner", phone: "+250788000000", businessName: `Hotel ${stamp}`,
  category: "hotel", country: "Rwanda", city: "Kigali", planId: plans[1].id,
});
ok(reg, "register");
assert.equal((await call("POST", "/auth/register", null, { email: ownerEmail, password: "Kigali-Hotel-77", fullName: "Dup", businessName: "Dup co" })).status, 409);
assert.equal((await call("POST", "/auth/register", null, { email: `x${stamp}@y.test`, password: "password123", fullName: "Weak", businessName: "Weak co" })).status, 400);
let owner = reg.body.token as string;
let ctx = (await call("GET", "/auth/me", owner)).body;
const bid = ctx.member.business.id as string;
assert.equal(ctx.member.role, "owner");
assert.equal(ctx.member.business.status, "pending");
assert.deepEqual(ctx.roles, []);
step("registration creates owner, pending business and signs in");

// --- platform admin got a notification, approves the business
const adminNotes = (await call("GET", "/notifications", admin)).body;
assert.ok(adminNotes.items.some((n: any) => n.title === "New business registered"), "admin notified of registration");
denied(await call("PATCH", `/admin/businesses/${bid}`, owner, { status: "active" }), "owner approving own business");
ok(await call("PATCH", `/admin/businesses/${bid}`, admin, { status: "active" }), "approve");
ctx = (await call("GET", "/auth/me", owner)).body;
assert.equal(ctx.member.business.status, "active");
assert.ok(ctx.member.business.subscription_expires_at, "trial started");
assert.ok((await call("GET", "/notifications", owner)).body.items.some((n: any) => n.title === "Your business is approved"));
step("only the super admin can approve; approval starts a trial and notifies the owner");

// --- owner sets up branch, tables, rooms, menu
const branches = (await call("GET", `/businesses/${bid}/branches`, owner)).body as any[];
assert.equal(branches.length, 1);
ok(await call("POST", `/businesses/${bid}/branches`, owner, { name: "Second", is_active: true }), "second branch (plan allows 3)");
ok(await call("POST", `/businesses/${bid}/branches`, owner, { name: "Third", is_active: true }), "third branch");
const fourth = await call("POST", `/businesses/${bid}/branches`, owner, { name: "Fourth", is_active: true });
assert.equal(fourth.status, 400, "plan branch limit");
step("branch limit of the plan is enforced");

ok(await call("POST", `/businesses/${bid}/units`, owner, { kind: "table", label: "5", branch_id: branches[0].id, capacity: 4, status: "available" }), "table");
ok(await call("POST", `/businesses/${bid}/units`, owner, { kind: "room", label: "101", branch_id: branches[0].id, capacity: 2, price: 50000, category: "Deluxe", status: "available" }), "room");
const units = (await call("GET", `/businesses/${bid}/units`, owner)).body as any[];
const table = units.find((u) => u.kind === "table");
const room = units.find((u) => u.kind === "room");
ok(await call("POST", `/businesses/${bid}/menu-categories`, owner, { name: "Mains" }), "category");
const cat = (await call("GET", `/businesses/${bid}/menu`, owner)).body.categories[0];
ok(await call("POST", `/businesses/${bid}/menu-items`, owner, { category_id: cat.id, name: "Brochette", price: 3500, description: "Grilled", is_available: true }), "item");
ok(await call("POST", `/businesses/${bid}/menu-items`, owner, { category_id: cat.id, name: "Juice", price: 1500, is_available: true }), "item 2");
const items = (await call("GET", `/businesses/${bid}/menu`, owner)).body.items as any[];
assert.equal(items.length, 2);
step("tables, rooms and menu can be created");

// --- guest scans the QR code and orders
const menu = (await call("GET", `/public/menu/${table.qr_token}`)).body;
assert.equal(menu.unit.label, "5");
assert.equal(menu.categories[0].items.length, 2);
assert.equal(menu.business.open, true);
const b1 = items.find((i) => i.name === "Brochette");
const j1 = items.find((i) => i.name === "Juice");
const order = (await call("POST", "/public/orders", null, {
  token: table.qr_token, items: [{ id: b1.id, quantity: 2 }, { id: j1.id, quantity: 1 }], customerName: "Guest", note: "No chili",
})).body;
assert.equal(order.ok, true, JSON.stringify(order));
assert.match(order.reference, /^ORD-\d{6}$/);
const tracking = (await call("GET", `/public/track/${order.trackingToken}`)).body;
assert.equal(tracking.total, 8500);
assert.equal(tracking.items.length, 2);
const order2 = (await call("POST", "/public/orders", null, { token: table.qr_token, items: [{ id: j1.id, quantity: 1 }] })).body;
assert.notEqual(order2.reference, order.reference);
const noUnit = (await call("POST", "/public/orders", null, { token: ctx.member.business.qr_token, items: [{ id: j1.id, quantity: 1 }] })).body;
assert.equal(noUnit.ok, false);
const roomReq = (await call("POST", "/public/requests", null, { token: room.qr_token, serviceType: "Extra towels", note: "" })).body;
assert.equal(roomReq.ok, true);
assert.match(roomReq.reference, /^SR-\d{6}$/);
assert.equal((await call("POST", "/public/feedback", null, { token: table.qr_token, kind: "complaint", rating: 2, comment: "Slow", name: "" })).body.ok, true);
const t2 = (await call("GET", `/businesses/${bid}/units`, owner)).body.find((u: any) => u.id === table.id);
assert.equal(t2.status, "occupied");
assert.equal(t2.qr_scans, 1);
step("guest can see the menu, order (server-priced), track, request service and leave feedback");

// --- owner sees orders, notifications and the dashboard
const orders = (await call("GET", `/businesses/${bid}/orders`, owner)).body as any[];
assert.equal(orders.length, 2);
assert.equal(orders.find((o) => o.reference === order.reference).order_items.length, 2);
const notes = (await call("GET", "/notifications", owner)).body;
assert.ok(notes.items.some((n: any) => n.title === `New order ${order.reference}`));
assert.ok(notes.unread >= 3);
ok(await call("POST", "/notifications/read", owner, {}), "mark all read");
assert.equal((await call("GET", "/notifications", owner)).body.unread, 0);
const dash = (await call("GET", `/businesses/${bid}/dashboard`, owner)).body;
assert.equal(dash.orders_today, 2);
assert.equal(dash.revenue_today, 10000);
assert.equal(dash.tables_total, 1);
assert.equal(dash.rooms_total, 1);
assert.equal(dash.requests_pending, 1);
assert.equal(dash.rating_count, 1);
assert.equal(dash.popular[0].name, "Brochette");
step("orders, notifications and dashboard numbers are right");

ok(await call("PATCH", `/orders/${orders[0].id}`, owner, { status: "confirmed" }), "advance order");
ok(await call("PATCH", `/orders/${orders[0].id}`, owner, { payment_status: "paid", payment_method: "cash" }), "pay order");
denied(await call("PATCH", `/orders/${orders[0].id}`, owner, { status: "flying" }), "bad status");
const today = new Date().toISOString().slice(0, 10);
const report = (await call("GET", `/businesses/${bid}/report?from=${today}&to=${today}`, owner)).body;
assert.equal(report.orders, 2);
assert.equal(report.paid, orders[0].total);
assert.equal(report.daily.length, 1);
step("order updates and reports work");

// --- team: a waiter gets limited access
ok(await call("POST", `/businesses/${bid}/employees`, owner, { username: `waiter${stamp}`, password: "Waiter-Pass-5", displayName: "Wendy Waiter", role: "waiter", branchId: null }), "add employee");
assert.equal((await call("POST", `/businesses/${bid}/employees`, owner, { username: `waiter${stamp}`, password: "Waiter-Pass-5", displayName: "Again", role: "waiter", branchId: null })).status, 409);
const waiter = (await call("POST", "/auth/login", null, { identifier: `waiter${stamp}`, password: "Waiter-Pass-5" })).body.token as string;
assert.ok(waiter);
const wctx = (await call("GET", "/auth/me", waiter)).body;
assert.equal(wctx.member.role, "waiter");
ok(await call("GET", `/businesses/${bid}/orders`, waiter), "waiter reads orders");
ok(await call("PATCH", `/orders/${orders[1].id}`, waiter, { status: "confirmed" }), "waiter advances order");
denied(await call("POST", `/businesses/${bid}/menu-items`, waiter, { category_id: cat.id, name: "Hack", price: 1 }), "waiter editing menu");
denied(await call("PATCH", `/businesses/${bid}`, waiter, { name: "Hacked" }), "waiter editing business");
denied(await call("GET", `/businesses/${bid}/payments`, waiter), "waiter reading payments");
denied(await call("GET", `/businesses/${bid}/tickets`, waiter), "waiter reading tickets");
denied(await call("POST", `/businesses/${bid}/delete-data`, waiter, { what: ["orders"] }), "waiter deleting data");
assert.equal((await call("GET", `/businesses/${bid}/team`, waiter)).body.length, 1, "waiter sees only themselves");
assert.equal((await call("GET", `/businesses/${bid}/team`, owner)).body.length, 2);
step("a waiter can work orders but cannot manage anything");

// --- another business cannot see this one's data
const other = (await call("POST", "/auth/register", null, { email: `other-${stamp}@cafe.test`, password: "Other-Cafe-Pass-1", fullName: "Other", businessName: `Cafe ${stamp}`, category: "cafe" })).body.token as string;
denied(await call("GET", `/businesses/${bid}/orders`, other), "other business reading orders");
denied(await call("PATCH", `/orders/${orders[0].id}`, other, { status: "cancelled" }), "other business changing order");
denied(await call("PATCH", `/menu-items/${b1.id}`, other, { price: 1 }), "other business changing price");
denied(await call("GET", `/admin/businesses`, owner), "owner on admin API");
denied(await call("GET", `/businesses/${bid}/orders`, null), "no token");
step("businesses are isolated from each other and from the admin API");
const cafeBranches = (await call("GET", "/auth/me", other)).body.member.business.id;
const cafeBranch = (await call("GET", `/businesses/${cafeBranches}/branches`, other)).body[0];
denied(await call("POST", `/businesses/${cafeBranches}/units`, other, { kind: "room", label: "1", branch_id: cafeBranch.id, capacity: 2, status: "available" }), "cafe creating a room");
ok(await call("POST", `/businesses/${cafeBranches}/units`, other, { kind: "table", label: "1", branch_id: cafeBranch.id, capacity: 2, status: "available" }), "cafe table");
step("non-lodging businesses cannot create rooms");


// --- suspended or expired business stops taking guest orders
const pendingOrderTry = (await call("POST", "/public/orders", null, { token: table.qr_token, items: [{ id: j1.id, quantity: 1 }] })).body;
assert.equal(pendingOrderTry.ok, true);
ok(await call("PATCH", `/admin/businesses/${bid}`, admin, { status: "suspended" }), "suspend");
assert.equal((await call("POST", "/public/orders", null, { token: table.qr_token, items: [{ id: j1.id, quantity: 1 }] })).body.ok, false);
denied(await call("PATCH", `/orders/${orders[0].id}`, owner, { status: "completed" }), "suspended business working");
ok(await call("PATCH", `/admin/businesses/${bid}`, admin, { status: "active" }), "reactivate");
step("suspended businesses stop taking orders");

// --- payments extend the subscription
const before = new Date((await call("GET", "/auth/me", owner)).body.member.business.subscription_expires_at).getTime();
const pay = await call("POST", `/admin/businesses/${bid}/payments`, admin, { plan_id: plans[1].id, amount: 35000, months: 2, method: "mobile_money", reference: "MM123" });
ok(pay, "record payment");
const after = new Date((await call("GET", "/auth/me", owner)).body.member.business.subscription_expires_at).getTime();
assert.ok(after - before > 55 * 86400000, "extended by about 2 months");
assert.equal((await call("GET", `/businesses/${bid}/payments`, owner)).body.length, 1);
denied(await call("POST", `/admin/businesses/${bid}/payments`, owner, { plan_id: plans[1].id, amount: 1, months: 1, method: "cash" }), "owner recording payment");
assert.ok((await call("GET", "/admin/payments", admin)).body.some((p: any) => p.businesses?.name === `Hotel ${stamp}`));
const adash = (await call("GET", "/admin/dashboard", admin)).body;
assert.ok(adash.businesses >= 2 && adash.revenue_total >= 35000 && adash.growth.length === 6);
step("recording a payment extends the subscription; admin dashboard works");

// --- support tickets both ways
const ticket = await call("POST", `/businesses/${bid}/tickets`, owner, { subject: "Printer", category: "technical", message: "QR will not print" });
ok(ticket, "create ticket");
assert.ok((await call("GET", "/notifications", admin)).body.items.some((n: any) => n.title === "New support ticket"));
ok(await call("POST", `/tickets/${ticket.body.id}/messages`, admin, { body: "Try again now" }), "staff reply");
assert.ok((await call("GET", "/notifications", owner)).body.items.some((n: any) => n.title === "Scamenu support replied"));
const msgs = (await call("GET", `/tickets/${ticket.body.id}/messages`, owner)).body as any[];
assert.deepEqual(msgs.map((m) => m.is_staff), [false, true]);
denied(await call("GET", `/tickets/${ticket.body.id}/messages`, other), "other business reading ticket");
ok(await call("PATCH", `/tickets/${ticket.body.id}`, owner, { status: "closed" }), "close ticket");
assert.ok((await call("GET", "/admin/tickets", admin)).body[0].businesses.name);
step("support tickets, replies and notifications work");

// --- contact form, plans, staff accounts, activity
assert.equal((await call("POST", "/public/contact", null, { name: "Visitor", email: "v@x.test", subject: "Hi", message: "Hello there", trap: "" })).body.ok, true);
assert.equal((await call("GET", "/admin/messages", admin)).body[0].name, "Visitor");
ok(await call("POST", "/admin/plans", admin, { name: `Temp ${stamp}`, description: "", price_monthly: 1, currency: "RWF", max_branches: 1, features: ["a", "b"], sort_order: 9, is_active: false }), "create plan");
denied(await call("POST", "/admin/plans", owner, { name: "x", price_monthly: 1, currency: "RWF", max_branches: 1, features: [] }), "owner creating plan");
ok(await call("POST", "/admin/support-admins", admin, { username: `help${stamp}`, password: "Helper-Pass-42", fullName: "Help Desk" }), "support admin");
const help = (await call("POST", "/auth/login", null, { identifier: `help${stamp}`, password: "Helper-Pass-42" })).body.token;
assert.deepEqual((await call("GET", "/auth/me", help)).body.roles, ["support_admin"]);
ok(await call("GET", "/admin/businesses?status=active&q=Hotel", help), "support admin reads businesses");
denied(await call("PATCH", `/admin/businesses/${bid}`, help, { status: "suspended" }), "support admin changing status");
assert.ok((await call("GET", "/admin/activity", admin)).body.length > 5);
assert.ok((await call("GET", "/admin/users", admin)).body.some((u: any) => u.platformRoles.includes("support_admin")));
step("contact form, plans, support admin accounts and activity log work");

// --- password change signs out old sessions; reset flow
const changed = await call("POST", "/auth/change-password", owner, { current: "Kigali-Hotel-77", password: "Kigali-Hotel-88" });
ok(changed, "change password");
assert.equal((await call("GET", "/auth/me", owner)).status, 401, "old session ends");
owner = changed.body.token;
ok(await call("GET", "/auth/me", owner), "new token works");
assert.equal((await call("POST", "/auth/forgot", null, { email: "nobody@nowhere.test" })).body.ok, true);
step("password change ends older sessions");

// --- delete data
denied(await call("GET", `/businesses/${bid}/data-summary`, waiter), "waiter reading data summary");
const sum = (await call("GET", `/businesses/${bid}/data-summary`, owner)).body;
assert.ok(sum.orders.total > 0 && sum.units.total > 0);
const recent = (await call("GET", `/businesses/${bid}/data-summary?older_than_days=30`, owner)).body;
assert.equal(recent.orders.matching, 0, "nothing is older than 30 days yet");
ok(await call("POST", `/businesses/${bid}/delete-data`, owner, { what: ["orders", "feedback"], older_than_days: 30 }), "delete old data");
assert.equal((await call("GET", `/businesses/${bid}/data-summary`, owner)).body.orders.total, sum.orders.total, "recent orders are kept");
ok(await call("POST", `/businesses/${bid}/delete-data`, owner, { what: ["orders", "feedback"] }), "delete data");
assert.equal((await call("GET", `/businesses/${bid}/orders`, owner)).body.length, 0);
assert.equal((await call("GET", `/businesses/${bid}/menu`, owner)).body.items.length, 2);
step("deleting selected data leaves the rest");

console.log(`\nAll ${passed} groups of checks passed.`);
