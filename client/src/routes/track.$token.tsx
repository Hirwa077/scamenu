import { createFileRoute, notFound, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Check, Phone, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { fmtDate, label, money, ORDER_FLOW, REQUEST_FLOW } from "@/lib/domain";
import { getTracking } from "@/lib/public";

const trackingQuery = (token: string) =>
  queryOptions({
    queryKey: ["tracking", token],
    queryFn: async () => {
      const data = await getTracking({ data: { token } });
      if (!data) throw notFound();
      return data;
    },
    refetchInterval: (q) => (q.state.data && (q.state.data.status === "completed" || q.state.data.status === "cancelled") ? false : 8_000),
  });

export const Route = createFileRoute("/track/$token")({
  loader: ({ context, params }) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.token)) throw notFound();
    return context.queryClient.ensureQueryData(trackingQuery(params.token));
  },
  head: () => ({
    meta: [
      { title: "Track your order — Scamenu" },
      { name: "description", content: "Follow the progress of your order or service request." },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: TrackError,
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-6 text-center">
      <div className="max-w-sm">
        <h1 className="text-2xl font-semibold">We couldn't find that order</h1>
        <p className="mt-2 text-sm text-muted-foreground">Scan the QR code again to place a new order or ask a member of staff.</p>
      </div>
    </div>
  ),
  component: TrackPage,
});

function TrackError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">This page didn't load</h1>
        <Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
      </div>
    </div>
  );
}

const STEP_TEXT: Record<string, string> = {
  pending: "Sent", confirmed: "Confirmed", preparing: "Being prepared", ready: "Ready", out_for_delivery: "On its way", completed: "Served",
  accepted: "Accepted", in_progress: "In progress",
};

function TrackPage() {
  const { token } = Route.useParams();
  const { data: t } = useSuspenseQuery(trackingQuery(token));
  const flow: readonly string[] = t.kind === "order" ? ORDER_FLOW : REQUEST_FLOW;
  const at = flow.indexOf(t.status);
  const cancelled = t.status === "cancelled";
  const doneText = t.kind === "order" ? "Served" : "Done";

  return (
    <div className="min-h-screen bg-secondary/60 px-4 py-8">
      <div className="mx-auto max-w-md">
        <p className="text-center text-sm font-semibold text-primary">{t.businessName}</p>
        <h1 className="mt-1 text-center text-3xl font-semibold">{t.title}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{t.reference} · {t.unitLabel} · {fmtDate(t.createdAt, true)}</p>

        <div className="mt-6 rounded-2xl border bg-card p-5 shadow-soft" aria-live="polite">
          {cancelled ? (
            <div className="text-center">
              <XCircle className="mx-auto size-10 text-destructive" />
              <p className="mt-3 font-semibold">This {t.kind === "order" ? "order" : "request"} was cancelled</p>
              <p className="mt-1 text-sm text-muted-foreground">Please ask a member of staff if you were not expecting this.</p>
            </div>
          ) : (
            <ol className="space-y-4">
              {flow.map((s, i) => {
                const done = i <= at;
                const current = i === at;
                return (
                  <li key={s} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                    <span className={`flex size-8 items-center justify-center rounded-full border-2 ${done ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>
                      {done ? <Check className="size-4" /> : <span className="text-xs font-bold">{i + 1}</span>}
                    </span>
                    <span className={current ? "font-bold text-foreground" : done ? "text-foreground" : "text-muted-foreground"}>
                      {s === "completed" ? doneText : (STEP_TEXT[s] ?? label(s))}
                      {current && s !== "completed" ? <span className="ml-2 text-xs font-medium text-primary">now</span> : null}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {t.items.length > 0 ? (
          <div className="mt-4 rounded-2xl border bg-card p-5 shadow-soft">
            <ul className="space-y-2 text-sm">
              {t.items.map((i) => (
                <li key={i.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2">
                  <span className="font-semibold">{i.quantity}×</span>
                  <span className="truncate">{i.name}</span>
                  <span className="text-muted-foreground">{money(i.unitPrice * i.quantity, t.currency)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t pt-3 font-semibold">
              <span>Total</span>
              <span>{money(t.total, t.currency)}</span>
            </div>
          </div>
        ) : null}

        <p className="mt-5 text-center text-xs text-muted-foreground">This page updates by itself. Keep it open to follow progress.</p>
        {t.phone ? (
          <a href={`tel:${t.phone}`} className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-primary"><Phone className="size-4" /> Call {t.businessName}</a>
        ) : null}
      </div>
    </div>
  );
}
