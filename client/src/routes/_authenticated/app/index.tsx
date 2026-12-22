import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BedDouble, BellRing, CalendarDays, CircleDollarSign, ReceiptText, Star, Table2, TrendingUp } from "lucide-react";

import { PageHeader, Panel, StatCard, StatusBadge } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { fmtDate, isLodging, money } from "@/lib/domain";
import { dashboardQuery, ordersQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({ meta: [{ title: "Dashboard — Scamenu" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(dashboardQuery(context.business.id)),
      context.queryClient.ensureQueryData(ordersQuery(context.business.id)),
    ]);
  },
  ...routeStates,
  component: Dashboard,
});

function Dashboard() {
  const { business, isManager } = Route.useRouteContext();
  const { data: d } = useSuspenseQuery(dashboardQuery(business.id));
  const { data: orders } = useSuspenseQuery(ordersQuery(business.id));
  const lodging = isLodging(business.category);
  const c = business.currency;
  const needsSetup = isManager && d.tables_total + d.rooms_total === 0;

  return (
    <>
      <PageHeader title={business.name} description="What is happening in your business right now." />
      {needsSetup ? (
        <div className="mb-6 rounded-xl border border-primary/30 bg-accent p-5">
          <h2 className="text-lg font-semibold">Let's get you ready for your first guest</h2>
          <p className="mt-1 text-sm text-muted-foreground">Add your menu, then your {lodging ? "rooms and tables" : "tables"}. Each one gets a QR code you can print.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild><Link to="/app/menu">Add your menu</Link></Button>
            <Button asChild variant="outline"><Link to="/app/units">Add {lodging ? "rooms and tables" : "tables"}</Link></Button>
          </div>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Orders today" value={d.orders_today} hint={`${d.orders_pending} in progress`} icon={ReceiptText} />
        <StatCard label="Revenue today" value={money(d.revenue_today, c)} icon={CircleDollarSign} />
        <StatCard label="Revenue this month" value={money(d.revenue_month, c)} icon={TrendingUp} />
        <StatCard label="Pending service requests" value={d.requests_pending} icon={BellRing} />
        {lodging ? (
          <StatCard label="Rooms" value={d.rooms_total} hint={`${d.rooms_available} available · ${d.rooms_occupied} occupied · ${d.rooms_reserved} reserved`} icon={BedDouble} />
        ) : null}
        <StatCard label="Tables" value={d.tables_total} hint={`${d.tables_occupied} occupied · ${d.tables_total - d.tables_occupied} free`} icon={Table2} />
        <StatCard label="Upcoming reservations" value={d.reservations_upcoming} icon={CalendarDays} />
        <StatCard label="Customer rating" value={d.rating_avg === null ? "—" : `${d.rating_avg} / 5`} hint={`${d.rating_count} review${d.rating_count === 1 ? "" : "s"}`} icon={Star} />
        {lodging ? null : <StatCard label="Completed orders" value={d.orders_completed} hint={`${d.orders_cancelled} cancelled`} icon={ReceiptText} />}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Recent orders" className="lg:col-span-2" action={<Link to="/app/orders" className="text-sm font-semibold text-primary hover:underline">All orders</Link>}>
          {orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders yet. They appear here the moment a guest sends one.</p>
          ) : (
            <ul className="divide-y">
              {orders.slice(0, 6).map((o) => (
                <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{o.reference} · {o.unit_label || "No table"}</p>
                    <p className="truncate text-xs text-muted-foreground">{fmtDate(o.created_at, true)} · {money(o.total, c)}</p>
                  </div>
                  <StatusBadge status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Popular in the last 30 days">
          {d.popular.length === 0 ? (
            <p className="text-sm text-muted-foreground">Your best sellers will show here.</p>
          ) : (
            <ol className="space-y-2.5">
              {d.popular.map((p, i) => (
                <li key={p.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">{i + 1}</span>
                  <span className="truncate">{p.name}</span>
                  <span className="font-semibold">{p.qty}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}
