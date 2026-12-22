import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ReceiptText } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { Confirm } from "@/components/app/confirm";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, label, money, nextStatus, ORDER_FLOW, PAYMENT_METHODS } from "@/lib/domain";
import { ordersQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/orders")({
  head: () => ({ meta: [{ title: "Orders — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(ordersQuery(context.business.id)),
  ...routeStates,
  component: OrdersPage,
});

const NEXT_LABEL: Record<string, string> = {
  confirmed: "Confirm order", preparing: "Start preparing", ready: "Mark ready", out_for_delivery: "Send out", completed: "Mark served",
};

function OrdersPage() {
  const { business } = Route.useRouteContext();
  const { data: orders } = useSuspenseQuery(ordersQuery(business.id));
  const [tab, setTab] = useState("active");
  const act = useAction([["biz", business.id]]);
  const isActive = (s: string) => s !== "completed" && s !== "cancelled";
  const shown = orders.filter((o) => (tab === "active" ? isActive(o.status) : o.status === tab));
  const count = orders.filter((o) => isActive(o.status)).length;

  return (
    <>
      <PageHeader title="Orders" description="New orders appear here automatically. Move each one forward as it is prepared and served." />
      <Tabs value={tab} onValueChange={setTab} className="mb-5">
        <TabsList>
          <TabsTrigger value="active">In progress ({count})</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
        </TabsList>
      </Tabs>
      {shown.length === 0 ? (
        <EmptyState icon={ReceiptText} title={tab === "active" ? "No orders in progress" : `No ${tab} orders`} text={tab === "active" ? "When a guest scans a QR code and orders, it shows up here within seconds." : undefined} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((o) => {
            const next = nextStatus(ORDER_FLOW, o.status);
            return (
              <article key={o.id} className="flex flex-col rounded-xl border bg-card p-4 shadow-soft">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-sans text-base font-bold tracking-normal">{o.unit_label || "No table"}</h2>
                    <p className="text-xs text-muted-foreground">{o.reference} · {fmtDate(o.created_at, true)}</p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <ul className="mt-3 flex-1 space-y-1 text-sm">
                  {o.order_items.map((i) => (
                    <li key={i.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2">
                      <span className="font-semibold">{i.quantity}×</span>
                      <span className="truncate">{i.name}</span>
                      <span className="text-muted-foreground">{money(i.unit_price * i.quantity, business.currency)}</span>
                    </li>
                  ))}
                </ul>
                {o.customer_name || o.note ? (
                  <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs">
                    {o.customer_name ? <strong>{o.customer_name}: </strong> : null}
                    {o.note ?? ""}
                  </p>
                ) : null}
                <div className="mt-3 flex items-center justify-between border-t pt-3">
                  <span className="font-display text-lg font-semibold">{money(o.total, business.currency)}</span>
                  <StatusBadge status={o.payment_status} />
                </div>
                {o.status !== "cancelled" ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {next ? (
                      <Button size="sm" onClick={() => void act(() => api.patch(`/orders/${o.id}`, { status: next }))}>
                        {NEXT_LABEL[next] ?? label(next)}
                      </Button>
                    ) : null}
                    {o.payment_status === "unpaid" ? (
                      <Select
                        value=""
                        onValueChange={(m) => void act(() => api.patch(`/orders/${o.id}`, { payment_status: "paid", payment_method: m }), "Payment recorded")}
                      >
                        <SelectTrigger className="h-8 w-36 text-xs" aria-label={`Record payment for ${o.reference}`}>
                          <SelectValue placeholder="Mark as paid…" />
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : o.payment_method ? (
                      <span className="text-xs text-muted-foreground">Paid by {label(o.payment_method)}</span>
                    ) : null}
                    {isActive(o.status) ? (
                      <Confirm
                        trigger={<Button size="sm" variant="ghost" className="ml-auto text-destructive">Cancel</Button>}
                        title={`Cancel order ${o.reference}?`}
                        text="The guest will see that the order was cancelled."
                        action="Cancel order"
                        onConfirm={() => void act(() => api.patch(`/orders/${o.id}`, { status: "cancelled" }), "Order cancelled")}
                      />
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
