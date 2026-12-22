import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Building2, CircleDollarSign, Clock, Hotel, LifeBuoy, TrendingUp, Users, UtensilsCrossed } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PageHeader, Panel, StatCard } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { label, money } from "@/lib/domain";
import { adminDashboardQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Platform dashboard — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminDashboardQuery),
  ...routeStates,
  component: AdminDashboardPage,
});

function AdminDashboardPage() {
  const { data: d } = useSuspenseQuery(adminDashboardQuery);
  return (
    <>
      <PageHeader title="Platform dashboard" description="Every business registered on Scamenu, at a glance.">
        {d.pending > 0 ? (
          <Button asChild>
            <Link to="/admin/businesses" search={{ status: "pending" }}>Review {d.pending} pending</Link>
          </Button>
        ) : null}
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Registered businesses" value={d.businesses} hint={`${d.active} active · ${d.suspended} suspended`} icon={Building2} />
        <StatCard label="Awaiting approval" value={d.pending} icon={Clock} />
        <StatCard label="Hotels and lodging" value={d.hotels} icon={Hotel} />
        <StatCard label="Restaurants, cafes, bars" value={d.restaurants} icon={UtensilsCrossed} />
        <StatCard label="Monthly recurring revenue" value={money(d.mrr)} hint="Active, paid-up businesses" icon={TrendingUp} />
        <StatCard label="Revenue this month" value={money(d.revenue_month)} hint={`${money(d.revenue_total)} all time`} icon={CircleDollarSign} />
        <StatCard label="Expired subscriptions" value={d.expired} icon={Clock} />
        <StatCard label="Users" value={d.users} hint={`${d.open_tickets} open tickets · ${d.unread_messages} unread messages`} icon={Users} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="New businesses per month" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.growth}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip cursor={{ fill: "var(--muted)" }} />
                <Bar dataKey="businesses" name="Businesses" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="By category">
          {d.by_category.length === 0 ? (
            <p className="text-sm text-muted-foreground">No businesses have registered yet.</p>
          ) : (
            <ul className="space-y-3">
              {d.by_category.map((c) => (
                <li key={c.category} className="flex items-center justify-between text-sm">
                  <span>{label(c.category)}</span>
                  <span className="font-semibold">{c.n}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex items-center gap-2 border-t pt-4 text-sm text-muted-foreground">
            <LifeBuoy className="size-4" />
            <Link to="/admin/support" className="font-medium text-primary hover:underline">Open support tickets</Link>
          </div>
        </Panel>
      </div>
    </>
  );
}
