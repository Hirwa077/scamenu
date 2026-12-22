import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";

import { PageHeader, Panel, StatCard, StatusBadge } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, label, money, subscriptionState } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { businessPaymentsQuery, plansQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/subscription")({
  head: () => ({ meta: [{ title: "Subscription — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(plansQuery),
      context.queryClient.ensureQueryData(businessPaymentsQuery(context.business.id)),
    ]);
  },
  ...routeStates,
  component: SubscriptionPage,
});

function SubscriptionPage() {
  const { business } = Route.useRouteContext();
  const router = useRouter();
  const { data: plans } = useSuspenseQuery(plansQuery);
  const { data: payments } = useSuspenseQuery(businessPaymentsQuery(business.id));
  const act = useAction([["biz", business.id]]);
  const current = plans.find((p) => p.id === business.plan_id);
  const state = subscriptionState(business.subscription_expires_at);

  async function request(planId: string | null, msg: string) {
    if (await act(() => api.patch(`/businesses/${business.id}`, { requested_plan_id: planId }), msg)) await router.invalidate();
  }

  return (
    <>
      <PageHeader title="Subscription" description="Your plan, when it runs out, and what you have paid." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Current plan" value={current?.name ?? "No plan"} hint={current ? `${money(current.price_monthly, current.currency)} / month` : undefined} />
        <StatCard label="Status" value={<StatusBadge status={state} text={state === "none" ? "Not started" : label(state)} />} />
        <StatCard label={state === "expired" ? "Expired on" : "Valid until"} value={fmtDate(business.subscription_expires_at)} />
      </div>
      <p className="mt-4 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
        To renew or change plan, pay the Scamenu team and they will record your payment. Your subscription is extended as soon as it is recorded.
        You can tell them which plan you want below.
      </p>
      <h2 className="mb-3 mt-8 text-xl font-semibold">Available plans</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.filter((p) => p.is_active || p.id === business.plan_id).map((p) => {
          const isCurrent = p.id === business.plan_id;
          const requested = p.id === business.requested_plan_id && !isCurrent;
          return (
            <div key={p.id} className={`flex flex-col rounded-xl border bg-card p-5 shadow-soft ${isCurrent ? "border-primary" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-semibold">{p.name}</h3>
                {isCurrent ? <StatusBadge status="active" text="Your plan" /> : requested ? <StatusBadge status="pending" text="Requested" /> : null}
              </div>
              <p className="mt-2 font-display text-2xl font-semibold">{money(p.price_monthly, p.currency)}<span className="font-sans text-sm font-medium text-muted-foreground"> / month</span></p>
              <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                {[...p.features, p.max_branches === 1 ? "1 branch" : `Up to ${p.max_branches} branches`].map((f) => (
                  <li key={f} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2"><Check className="mt-0.5 size-4 text-success" />{f}</li>
                ))}
              </ul>
              {isCurrent ? null : requested ? (
                <Button variant="outline" className="mt-4" onClick={() => void request(null, "Request withdrawn")}>Withdraw request</Button>
              ) : (
                <Button variant="outline" className="mt-4" onClick={() => void request(p.id, `We've told the Scamenu team you want ${p.name}`)}>Ask for this plan</Button>
              )}
            </div>
          );
        })}
      </div>
      <Panel title="Payment history" className="mt-8">
        {payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments have been recorded for your business yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Paid on</TableHead><TableHead>Plan</TableHead><TableHead>Period</TableHead><TableHead>Method</TableHead><TableHead className="text-right">Amount</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-nowrap">{fmtDate(p.paid_at)}</TableCell>
                    <TableCell>{p.plan_name} · {p.months} mo</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(p.period_start)} – {fmtDate(p.period_end)}</TableCell>
                    <TableCell>{label(p.method)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold">{money(p.amount, p.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
    </>
  );
}
