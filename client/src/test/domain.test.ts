import { describe, expect, it } from "vitest";

import { isOpenForCustomers, loginEmail, nextStatus, ORDER_FLOW, priceOrder, subscriptionState } from "@/lib/domain";

describe("sign-in names", () => {
  it("turns a username into its internal address and keeps real emails", () => {
    expect(loginEmail(" Prince ")).toBe("prince@users.scamenu.app");
    expect(loginEmail("Owner@Hotel.rw")).toBe("owner@hotel.rw");
  });
  it("rejects names that are not valid usernames or emails", () => {
    expect(loginEmail("a")).toBeNull();
    expect(loginEmail("bad name")).toBeNull();
    expect(loginEmail("x@y")).toBeNull();
  });
});

describe("order pricing", () => {
  const menu = [
    { id: "a", name: "Brochette", price: 3500 },
    { id: "b", name: "Juice", price: 1500 },
  ];
  it("totals from stored prices and merges repeated items", () => {
    const r = priceOrder([{ id: "a", quantity: 2 }, { id: "b", quantity: 1 }, { id: "a", quantity: 1 }], menu);
    expect(r.total).toBe(12000);
    expect(r.items).toHaveLength(2);
  });
  it("refuses unavailable items, empty carts and bad quantities", () => {
    expect(() => priceOrder([{ id: "zzz", quantity: 1 }], menu)).toThrow();
    expect(() => priceOrder([], menu)).toThrow();
    expect(() => priceOrder([{ id: "a", quantity: 0 }], menu)).toThrow();
  });
});

describe("business access", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  it("classifies subscriptions", () => {
    expect(subscriptionState(null, now)).toBe("none");
    expect(subscriptionState("2026-06-14T12:00:00Z", now)).toBe("expired");
    expect(subscriptionState("2026-06-18T12:00:00Z", now)).toBe("expiring");
    expect(subscriptionState("2026-08-01T12:00:00Z", now)).toBe("active");
  });
  it("only lets customers order from approved, paid-up businesses", () => {
    expect(isOpenForCustomers({ status: "active", subscription_expires_at: "2026-08-01T00:00:00Z" }, now)).toBe(true);
    expect(isOpenForCustomers({ status: "active", subscription_expires_at: "2026-06-01T00:00:00Z" }, now)).toBe(false);
    expect(isOpenForCustomers({ status: "pending", subscription_expires_at: null }, now)).toBe(false);
    expect(isOpenForCustomers({ status: "suspended", subscription_expires_at: "2026-08-01T00:00:00Z" }, now)).toBe(false);
  });
  it("moves orders one step at a time and stops at completed", () => {
    expect(nextStatus(ORDER_FLOW, "pending")).toBe("confirmed");
    expect(nextStatus(ORDER_FLOW, "completed")).toBeNull();
    expect(nextStatus(ORDER_FLOW, "cancelled")).toBeNull();
  });
});

describe("notifications", () => {
  it("open the page that matches the person's side of Scamenu", async () => {
    const { notificationTarget } = await import("@/lib/domain");
    expect(notificationTarget("order", "app")).toBe("/app/orders");
    expect(notificationTarget("request", "app")).toBe("/app/requests");
    expect(notificationTarget("ticket", "app")).toBe("/app/support");
    expect(notificationTarget("ticket", "admin")).toBe("/admin/support");
    expect(notificationTarget("business", "admin")).toBe("/admin/businesses");
    expect(notificationTarget("contact", "admin")).toBe("/admin/messages");
  });
});

describe("deleting business data", () => {
  it("is for the owner and admins only", async () => {
    const { canDeleteBusinessData } = await import("@/lib/domain");
    expect(canDeleteBusinessData("owner")).toBe(true);
    expect(canDeleteBusinessData("admin")).toBe(true);
    expect(canDeleteBusinessData("branch_manager")).toBe(false);
    expect(canDeleteBusinessData("waiter")).toBe(false);
  });
});
