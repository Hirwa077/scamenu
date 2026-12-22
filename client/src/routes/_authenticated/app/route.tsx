import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import {
  BarChart3, BellRing, Building, CalendarDays, CreditCard, LayoutDashboard, LifeBuoy, MessageSquareHeart, QrCode, ReceiptText,
  Settings, Users, UtensilsCrossed, AlertTriangle,
} from "lucide-react";

import { PageLoading } from "@/components/app/bits";
import { PortalShell, type NavItem } from "@/components/app/portal-shell";
import { Button } from "@/components/ui/button";
import { displayLogin, isLodging, label, MANAGER_ROLES, subscriptionState } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/app")({
  beforeLoad: ({ context }) => {
    const member = context.me.member;
    if (!member) {
      if (context.me.roles.length > 0) throw redirect({ to: "/admin" });
      throw redirect({ to: "/welcome" });
    }
    return {
      business: member.business,
      member: { id: member.id, role: member.role, branchId: member.branch_id, name: member.display_name },
      isManager: MANAGER_ROLES.includes(member.role),
    };
  },
  pendingComponent: PageLoading,
  component: AppLayout,
});

function AppLayout() {
  const { business, member, isManager, user } = Route.useRouteContext();
  const lodging = isLodging(business.category);
  const sub = subscriptionState(business.subscription_expires_at);

  const items: NavItem[] = [
    { to: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { to: "/app/orders", label: "Orders", icon: ReceiptText },
    ...(lodging ? [{ to: "/app/requests", label: "Room service", icon: BellRing }] : []),
    { to: "/app/reservations", label: "Reservations", icon: CalendarDays },
    ...(isManager
      ? [
          { to: "/app/menu", label: "Menu", icon: UtensilsCrossed },
          { to: "/app/units", label: lodging ? "Rooms, tables & QR" : "Tables & QR codes", icon: QrCode },
          { to: "/app/branches", label: "Branches", icon: Building },
          { to: "/app/team", label: "Team", icon: Users },
          { to: "/app/feedback", label: "Feedback", icon: MessageSquareHeart },
          { to: "/app/reports", label: "Reports", icon: BarChart3 },
          { to: "/app/subscription", label: "Subscription", icon: CreditCard },
          { to: "/app/support", label: "Support", icon: LifeBuoy },
          { to: "/app/settings", label: "Settings", icon: Settings },
        ]
      : [{ to: "/app/account", label: "My account", icon: Settings }]),
  ];

  const blocked = business.status === "suspended" || business.status === "deactivated";
  const notice =
    business.status === "pending"
      ? "Your business is awaiting approval. You can set everything up now; customers can order once the account is approved."
      : sub === "expired"
        ? "Your subscription has expired. Customers cannot place orders until it is renewed."
        : sub === "expiring"
          ? "Your subscription expires within 7 days. Renew it to keep taking orders."
          : null;

  return (
    <PortalShell
      items={blocked ? [] : items}
      title={business.name}
      subtitle={label(member.role)}
      userName={member.name || displayLogin(user.email)}
      userId={user.id}
      portal="app"
      banner={
        notice && !blocked ? (
          <div className="no-print flex items-center gap-3 border-b bg-warning/20 px-4 py-2.5 text-sm text-brand-foreground sm:px-8">
            <AlertTriangle className="size-4 shrink-0" />
            <p className="min-w-0 flex-1">{notice}</p>
            {isManager && business.status !== "pending" ? (
              <Link to="/app/subscription" className="shrink-0 font-semibold underline">Subscription</Link>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {blocked ? (
        <div className="mx-auto max-w-lg rounded-2xl border bg-card p-8 text-center shadow-soft">
          <AlertTriangle className="mx-auto size-10 text-destructive" />
          <h1 className="mt-4 text-2xl font-semibold">This account is {business.status}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {business.name} cannot be used right now. Please contact the Scamenu team to find out why and what to do next.
          </p>
          <Button asChild className="mt-5"><Link to="/contact">Contact support</Link></Button>
        </div>
      ) : (
        <Outlet />
      )}
    </PortalShell>
  );
}
