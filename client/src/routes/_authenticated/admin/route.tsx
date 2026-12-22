import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { Activity, Building2, CreditCard, Inbox, Layers, LayoutDashboard, LifeBuoy, Settings, Users } from "lucide-react";

import { PageLoading } from "@/components/app/bits";
import { PortalShell, type NavItem } from "@/components/app/portal-shell";
import { displayLogin } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: ({ context }) => {
    const roles = context.me.roles;
    if (roles.length === 0) throw redirect({ to: "/app" });
    return { isSuper: roles.includes("super_admin") };
  },
  pendingComponent: PageLoading,
  component: AdminLayout,
});

function AdminLayout() {
  const { isSuper, user } = Route.useRouteContext();
  const items: NavItem[] = [
    { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { to: "/admin/businesses", label: "Businesses", icon: Building2 },
    ...(isSuper
      ? [
          { to: "/admin/plans", label: "Plans", icon: Layers },
          { to: "/admin/payments", label: "Payments", icon: CreditCard },
          { to: "/admin/users", label: "Users", icon: Users },
        ]
      : []),
    { to: "/admin/support", label: "Support tickets", icon: LifeBuoy },
    { to: "/admin/messages", label: "Contact messages", icon: Inbox },
    { to: "/admin/activity", label: "Activity log", icon: Activity },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ];
  return (
    <PortalShell items={items} title="Platform control" subtitle={isSuper ? "Super admin" : "Support admin"} userName={displayLogin(user.email)} userId={user.id} portal="admin">
      <Outlet />
    </PortalShell>
  );
}
