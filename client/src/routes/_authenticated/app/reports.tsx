import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { z } from "zod";

import { PageHeader, Panel, StatCard } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { label, money } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { reportQuery } from "@/lib/queries";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function range(s: { from?: string | undefined; to?: string | undefined }) {
  const today = new Date();
  const to = s.to && DATE.test(s.to) ? s.to : iso(today);
  const start = new Date(today);
  start.setDate(start.getDate() - 29);
  let from = s.from && DATE.test(s.from) ? s.from : iso(start);
  if (from > to) from = to;
  // Keep the report to one year at most.
  const min = new Date(`${to}T00:00:00`);
  min.setDate(min.getDate() - 365);
  if (from < iso(min)) from = iso(min);
  return { from, to };
}

export const Route = createFileRoute("/_authenticated/app/reports")({
  head: () => ({ meta: [{ title: "Reports — Scamenu" }] }),
  validateSearch: z.object({ from: z.string().optional(), to: z.string().optional() }),
  loaderDeps: ({ search }) => range(search),
  beforeLoad: managerOnly,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(reportQuery(context.business.id, deps.from, deps.to)),
  ...routeStates,
  component: ReportsPage,
});

function ReportsPage() {
  const { business } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const { from, to } = range(Route.useSearch());
  const { data: r } = useSuspenseQuery(reportQuery(business.id, from, to));
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const c = business.currency;

  function exportCsv() {
    const lines = [["Date", "Orders", `Revenue (${c})`], ...r.daily.map((d) => [d.day, String(d.orders), String(d.revenue)])];
    const csv = lines.map((l) => l.map((x) => `"${x.replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `scamenu-sales-${from}-to-${to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const List = ({ rows, empty }: { rows: { key: string; left: string; right: string }[]; empty: string }) =>
    rows.length === 0 ? (
      <p className="text-sm text-muted-foreground">{empty}</p>
    ) : (
      <ul className="space-y-2">
        {rows.map((x) => (
          <li key={x.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
            <span className="truncate">{x.left}</span>
            <span className="font-semibold">{x.right}</span>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader title="Reports" description="Sales, orders and service for the dates you choose.">
        <Button variant="outline" onClick={exportCsv}><Download /> Export daily sales</Button>
      </PageHeader>
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void navigate({ to: ".", search: { from: f, to: t } });
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="rep-from">From</Label>
          <Input id="rep-from" type="date" value={f} max={t} onChange={(e) => setF(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rep-to">To</Label>
          <Input id="rep-to" type="date" value={t} min={f} onChange={(e) => setT(e.target.value)} />
        </div>
        <Button type="submit">Show report</Button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Orders" value={r.orders} />
        <StatCard label="Revenue" value={money(r.revenue, c)} hint="Excludes cancelled orders" />
        <StatCard label="Paid" value={money(r.paid, c)} />
        <StatCard label="Outstanding" value={money(r.outstanding, c)} hint="Not yet marked as paid" />
      </div>
      <Panel title="Revenue per day" className="mt-6">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r.daily}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={11} tickFormatter={(d: string) => d.slice(5)} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={56} />
              <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(v: number) => money(v, c)} />
              <Bar dataKey="revenue" name="Revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Popular items">
          <List rows={r.top_items.map((x) => ({ key: x.name, left: `${x.qty}× ${x.name}`, right: money(x.amount, c) }))} empty="No items sold in these dates." />
        </Panel>
        <Panel title="By table or room">
          <List rows={r.by_unit.map((x) => ({ key: x.unit, left: `${x.unit} (${x.n})`, right: money(x.amount, c) }))} empty="No orders in these dates." />
        </Panel>
        <Panel title="By payment method">
          <List rows={r.by_method.map((x) => ({ key: x.method, left: `${label(x.method)} (${x.n})`, right: money(x.amount, c) }))} empty="No payments in these dates." />
        </Panel>
        <Panel title="Orders by status">
          <List rows={r.by_status.map((x) => ({ key: x.status, left: label(x.status), right: String(x.n) }))} empty="No orders in these dates." />
        </Panel>
        <Panel title="Service requests">
          <List rows={r.requests.map((x) => ({ key: x.service_type, left: x.service_type, right: String(x.n) }))} empty="No service requests in these dates." />
        </Panel>
        <Panel title="Customer rating">
          <p className="font-display text-3xl font-semibold">{r.rating_avg === null ? "—" : `${r.rating_avg} / 5`}</p>
          <p className="mt-1 text-sm text-muted-foreground">{r.rating_count} review{r.rating_count === 1 ? "" : "s"} in these dates</p>
        </Panel>
      </div>
    </>
  );
}
