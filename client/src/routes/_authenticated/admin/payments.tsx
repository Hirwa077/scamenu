import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, label, money } from "@/lib/domain";
import { adminPaymentsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  head: () => ({ meta: [{ title: "Subscription payments — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminPaymentsQuery),
  ...routeStates,
  component: PaymentsPage,
});

function PaymentsPage() {
  const { data: rows } = useSuspenseQuery(adminPaymentsQuery);
  return (
    <>
      <PageHeader title="Subscription payments" description="Every payment recorded against a business. Record a new one from the Businesses page." />
      {rows.length === 0 ? (
        <EmptyState icon={CreditCard} title="No payments recorded yet" text="Open Businesses, choose a business and pick Record payment." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Paid on</TableHead><TableHead>Business</TableHead><TableHead>Plan</TableHead><TableHead>Period</TableHead>
                <TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="whitespace-nowrap">{fmtDate(p.paid_at)}</TableCell>
                  <TableCell className="font-medium">{p.businesses?.name ?? "—"}</TableCell>
                  <TableCell>{p.plan_name} · {p.months} mo</TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(p.period_start)} – {fmtDate(p.period_end)}</TableCell>
                  <TableCell>{label(p.method)}</TableCell>
                  <TableCell>{p.reference ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-semibold">{money(p.amount, p.currency)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
