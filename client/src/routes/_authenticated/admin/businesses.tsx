import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Building2, MoreHorizontal, Search } from "lucide-react";
import { z } from "zod";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { FormDialog, num, str, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, label, money, PAYMENT_METHODS, subscriptionState, type Business } from "@/lib/domain";
import { adminBusinessesQuery, plansQuery } from "@/lib/queries";

const search = z.object({ q: z.string().optional(), status: z.string().optional() });

export const Route = createFileRoute("/_authenticated/admin/businesses")({
  head: () => ({ meta: [{ title: "Businesses — Scamenu" }] }),
  validateSearch: search,
  loaderDeps: ({ search: s }) => ({ q: s.q ?? "", status: s.status ?? "all" }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(adminBusinessesQuery(deps.q, deps.status)),
      context.queryClient.ensureQueryData(plansQuery),
    ]);
  },
  ...routeStates,
  component: BusinessesPage,
});

const STATUSES = ["all", "pending", "active", "suspended", "deactivated"];

function BusinessesPage() {
  const { isSuper } = Route.useRouteContext();
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const q = s.q ?? "";
  const status = STATUSES.includes(s.status ?? "") ? (s.status ?? "all") : "all";
  const { data: rows } = useSuspenseQuery(adminBusinessesQuery(q, status));
  const { data: plans } = useSuspenseQuery(plansQuery);
  const [term, setTerm] = useState(q);
  const [paying, setPaying] = useState<Business | null>(null);
  const [viewing, setViewing] = useState<Business | null>(null);
  const act = useAction([["admin"]]);
  const planName = (id: string | null) => plans.find((p) => p.id === id)?.name ?? "No plan";

  const setStatus = (b: Business, next: Business["status"], msg: string) =>
    act(() => api.patch(`/admin/businesses/${b.id}`, { status: next }), msg);

  async function recordPayment(v: Values) {
    if (!paying) return false;
    return act(
      () =>
        api.post(`/admin/businesses/${paying.id}/payments`, {
          plan_id: str(v, "plan"), amount: num(v, "amount"), months: Math.round(num(v, "months")),
          method: str(v, "method"), reference: str(v, "reference"),
        }),
      "Payment recorded and subscription extended",
    );
  }

  const defaultPlan = paying ? (plans.find((p) => p.id === (paying.requested_plan_id ?? paying.plan_id)) ?? plans[0]) : undefined;

  return (
    <>
      <PageHeader title="Businesses" description="Approve registrations, suspend or reactivate accounts, and manage each business's plan." />
      <form
        className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void navigate({ to: ".", search: (prev) => ({ ...prev, q: term.trim() || undefined }) });
        }}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search businesses" placeholder="Search by name, email or city" className="pl-9" value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        <Select value={status} onValueChange={(v) => void navigate({ to: ".", search: (prev) => ({ ...prev, status: v === "all" ? undefined : v }) })}>
          <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUSES.map((x) => <SelectItem key={x} value={x}>{x === "all" ? "All statuses" : label(x)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline">Search</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState icon={Building2} title="No businesses found" text={q || status !== "all" ? "Try a different search or status." : "Businesses appear here as soon as they register."} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Subscription</TableHead>
                <TableHead>Registered</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((b) => {
                const sub = subscriptionState(b.subscription_expires_at);
                return (
                  <TableRow key={b.id}>
                    <TableCell>
                      <button className="text-left font-semibold hover:underline" onClick={() => setViewing(b)}>{b.name}</button>
                      <p className="text-xs text-muted-foreground">{[b.city, b.country].filter(Boolean).join(", ") || b.email}</p>
                    </TableCell>
                    <TableCell>{label(b.category)}</TableCell>
                    <TableCell><StatusBadge status={b.status} /></TableCell>
                    <TableCell>
                      {planName(b.plan_id)}
                      {b.requested_plan_id && b.requested_plan_id !== b.plan_id ? (
                        <p className="text-xs text-brand-foreground">Asked for {planName(b.requested_plan_id)}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {sub === "none" ? <span className="text-muted-foreground">Not started</span> : (
                        <>
                          <StatusBadge status={sub} />
                          <p className="mt-0.5 text-xs text-muted-foreground">until {fmtDate(b.subscription_expires_at)}</p>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(b.created_at)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Actions for ${b.name}`}><MoreHorizontal /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setViewing(b)}>View details</DropdownMenuItem>
                          {isSuper ? (
                            <>
                              <DropdownMenuSeparator />
                              {b.status === "pending" ? <DropdownMenuItem onSelect={() => setStatus(b, "active", `${b.name} approved`)}>Approve</DropdownMenuItem> : null}
                              {b.status === "suspended" || b.status === "deactivated" ? <DropdownMenuItem onSelect={() => setStatus(b, "active", `${b.name} reactivated`)}>Reactivate</DropdownMenuItem> : null}
                              {b.status === "active" || b.status === "pending" ? <DropdownMenuItem onSelect={() => setStatus(b, "suspended", `${b.name} suspended`)}>Suspend</DropdownMenuItem> : null}
                              {b.status !== "deactivated" ? <DropdownMenuItem onSelect={() => setStatus(b, "deactivated", `${b.name} deactivated`)}>Deactivate</DropdownMenuItem> : null}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => setPaying(b)}>Record payment</DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <FormDialog
        key={paying?.id ?? "none"}
        open={paying !== null}
        onOpenChange={(o) => (o ? null : setPaying(null))}
        title={`Record payment${paying ? ` — ${paying.name}` : ""}`}
        description="Extends the subscription from its current end date (or from today if it has already ended) and sets the plan."
        submitLabel="Record payment"
        fields={[
          { name: "plan", label: "Plan", type: "select", required: true, options: plans.map((p) => ({ value: p.id, label: `${p.name} — ${money(p.price_monthly, p.currency)} / month` })) },
          { name: "months", label: "Months paid for", type: "number", required: true, min: 1 },
          { name: "amount", label: "Amount received", type: "number", required: true, min: 0, step: "0.01" },
          { name: "method", label: "Payment method", type: "select", required: true, options: PAYMENT_METHODS },
          { name: "reference", label: "Reference (optional)", placeholder: "Receipt or transaction number" },
        ]}
        initial={{ plan: defaultPlan?.id ?? "", months: "1", amount: String(defaultPlan?.price_monthly ?? 0), method: "mobile_money", reference: "" }}
        onSubmit={recordPayment}
      />

      <Dialog open={viewing !== null} onOpenChange={(o) => (o ? null : setViewing(null))}>
        <DialogContent className="sm:max-w-lg">
          {viewing ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-xl">{viewing.name}</DialogTitle>
                <DialogDescription>{label(viewing.category)} · registered {fmtDate(viewing.created_at)}</DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                {(
                  [
                    ["Status", label(viewing.status)],
                    ["Plan", planName(viewing.plan_id)],
                    ["Subscription ends", fmtDate(viewing.subscription_expires_at)],
                    ["Email", viewing.email],
                    ["Phone", viewing.phone],
                    ["Location", [viewing.address, viewing.city, viewing.country].filter(Boolean).join(", ")],
                    ["Website", viewing.website],
                    ["Registration no.", viewing.registration_number],
                    ["Description", viewing.description],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="break-words">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
