import { queryOptions } from "@tanstack/react-query";

import { http } from "@/lib/api";
import type {
  ActivityLog, Branch, ContactMessage, Feedback, Member, MenuCategory, MenuItem, Notification, Order, OrderItem, Plan, Profile,
  Reservation, ServiceRequest, SubscriptionPayment, SupportTicket, TicketMessage, Unit, Business,
} from "@/lib/types";

type WithBusinessName<T> = T & { businesses: { name: string } | null };
export type OrderWithItems = Order & { order_items: Pick<OrderItem, "id" | "name" | "quantity" | "unit_price">[] };
export type AdminUser = Profile & {
  business_members: { role: string; is_active: boolean; businesses: { name: string } | null }[];
  platformRoles: string[];
};

export type AdminDashboard = {
  businesses: number; pending: number; active: number; suspended: number; deactivated: number; expired: number;
  hotels: number; restaurants: number; users: number; revenue_total: number; revenue_month: number; mrr: number;
  open_tickets: number; unread_messages: number;
  by_category: { category: string; n: number }[];
  growth: { month: string; businesses: number; revenue: number }[];
};

export type BusinessDashboard = {
  tables_total: number; tables_occupied: number; rooms_total: number; rooms_available: number; rooms_occupied: number;
  rooms_reserved: number; orders_today: number; orders_pending: number; orders_completed: number; orders_cancelled: number;
  revenue_today: number; revenue_month: number; requests_pending: number; reservations_upcoming: number;
  rating_avg: number | null; rating_count: number; popular: { name: string; qty: number }[];
};

export type BusinessReport = {
  orders: number; revenue: number; paid: number; outstanding: number;
  daily: { day: string; orders: number; revenue: number }[];
  by_status: { status: string; n: number }[];
  by_method: { method: string; n: number; amount: number }[];
  by_unit: { unit: string; n: number; amount: number }[];
  top_items: { name: string; qty: number; amount: number }[];
  requests: { service_type: string; n: number }[];
  rating_avg: number | null; rating_count: number;
};

// ---------- shared ----------
export const plansQuery = queryOptions({ queryKey: ["plans"], queryFn: () => http.get<Plan[]>("/plans") });

// ---------- platform ----------
export const adminDashboardQuery = queryOptions({
  queryKey: ["admin", "dashboard"],
  queryFn: () => http.get<AdminDashboard>("/admin/dashboard"),
});

export const adminBusinessesQuery = (q: string, status: string) =>
  queryOptions({
    queryKey: ["admin", "businesses", q, status],
    queryFn: () => http.get<Business[]>(`/admin/businesses?${new URLSearchParams({ q, status })}`),
  });

export const adminPaymentsQuery = queryOptions({
  queryKey: ["admin", "payments"],
  queryFn: () => http.get<WithBusinessName<SubscriptionPayment>[]>("/admin/payments"),
});

export const adminUsersQuery = queryOptions({
  queryKey: ["admin", "users"],
  queryFn: () => http.get<AdminUser[]>("/admin/users"),
});

export const adminTicketsQuery = queryOptions({
  queryKey: ["tickets", "admin"],
  queryFn: () => http.get<WithBusinessName<SupportTicket>[]>("/admin/tickets"),
});

export const ticketMessagesQuery = (ticketId: string) =>
  queryOptions({
    queryKey: ["tickets", "messages", ticketId],
    queryFn: () => http.get<TicketMessage[]>(`/tickets/${ticketId}/messages`),
    refetchInterval: 15_000,
  });

export const contactMessagesQuery = queryOptions({
  queryKey: ["admin", "messages"],
  queryFn: () => http.get<ContactMessage[]>("/admin/messages"),
});

export const activityQuery = queryOptions({
  queryKey: ["admin", "activity"],
  queryFn: () => http.get<WithBusinessName<ActivityLog>[]>("/admin/activity"),
});

// ---------- business ----------
const biz = (bid: string, path: string) => `/businesses/${bid}/${path}`;

export const dashboardQuery = (bid: string) =>
  queryOptions({
    queryKey: ["biz", bid, "dashboard"],
    queryFn: () => http.get<BusinessDashboard>(biz(bid, "dashboard")),
    refetchInterval: 30_000,
  });

export const reportQuery = (bid: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["biz", bid, "report", from, to],
    queryFn: () => http.get<BusinessReport>(biz(bid, `report?${new URLSearchParams({ from, to })}`)),
  });

export const ordersQuery = (bid: string) =>
  queryOptions({
    queryKey: ["biz", bid, "orders"],
    queryFn: () => http.get<OrderWithItems[]>(biz(bid, "orders")),
    refetchInterval: 5_000,
  });

export const requestsQuery = (bid: string) =>
  queryOptions({
    queryKey: ["biz", bid, "requests"],
    queryFn: () => http.get<ServiceRequest[]>(biz(bid, "requests")),
    refetchInterval: 5_000,
  });

export const branchesQuery = (bid: string) =>
  queryOptions({ queryKey: ["biz", bid, "branches"], queryFn: () => http.get<Branch[]>(biz(bid, "branches")) });

export const unitsQuery = (bid: string) =>
  queryOptions({ queryKey: ["biz", bid, "units"], queryFn: () => http.get<Unit[]>(biz(bid, "units")) });

export const menuQuery = (bid: string) =>
  queryOptions({
    queryKey: ["biz", bid, "menu"],
    queryFn: () => http.get<{ categories: MenuCategory[]; items: MenuItem[] }>(biz(bid, "menu")),
  });

export const reservationsQuery = (bid: string) =>
  queryOptions({ queryKey: ["biz", bid, "reservations"], queryFn: () => http.get<Reservation[]>(biz(bid, "reservations")) });

export const teamQuery = (bid: string) =>
  queryOptions({ queryKey: ["biz", bid, "team"], queryFn: () => http.get<Member[]>(biz(bid, "team")) });

export const feedbackQuery = (bid: string) =>
  queryOptions({ queryKey: ["biz", bid, "feedback"], queryFn: () => http.get<Feedback[]>(biz(bid, "feedback")) });

export const businessPaymentsQuery = (bid: string) =>
  queryOptions({ queryKey: ["biz", bid, "payments"], queryFn: () => http.get<SubscriptionPayment[]>(biz(bid, "payments")) });

export const businessTicketsQuery = (bid: string) =>
  queryOptions({ queryKey: ["tickets", "biz", bid], queryFn: () => http.get<SupportTicket[]>(biz(bid, "tickets")) });

// ---------- notifications ----------
export const notificationsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["notifications", userId],
    queryFn: () => http.get<{ items: Pick<Notification, "id" | "kind" | "title" | "body" | "read_at" | "created_at">[]; unread: number }>("/notifications"),
    refetchInterval: 5_000,
  });
