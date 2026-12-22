import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BellRing } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, nextStatus, REQUEST_FLOW } from "@/lib/domain";
import { requestsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/requests")({
  head: () => ({ meta: [{ title: "Service requests — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(requestsQuery(context.business.id)),
  ...routeStates,
  component: RequestsPage,
});

const NEXT_LABEL: Record<string, string> = { accepted: "Accept", in_progress: "Start", completed: "Mark done" };

function RequestsPage() {
  const { business, user } = Route.useRouteContext();
  const { data: rows } = useSuspenseQuery(requestsQuery(business.id));
  const [tab, setTab] = useState("active");
  const act = useAction([["biz", business.id]]);
  const isActive = (s: string) => s !== "completed" && s !== "cancelled";
  const shown = rows.filter((r) => (tab === "active" ? isActive(r.status) : !isActive(r.status)));

  return (
    <>
      <PageHeader title="Service requests" description="Requests guests send from the QR code in their room: towels, cleaning, laundry, meals and more." />
      <Tabs value={tab} onValueChange={setTab} className="mb-5">
        <TabsList>
          <TabsTrigger value="active">Open ({rows.filter((r) => isActive(r.status)).length})</TabsTrigger>
          <TabsTrigger value="done">History</TabsTrigger>
        </TabsList>
      </Tabs>
      {shown.length === 0 ? (
        <EmptyState icon={BellRing} title={tab === "active" ? "No open requests" : "No past requests"} text={tab === "active" ? "New requests show up here within seconds." : undefined} />
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => {
            const next = nextStatus(REQUEST_FLOW, r.status);
            return (
              <li key={r.id} className="rounded-xl border bg-card p-4 shadow-soft">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{r.service_type} <span className="font-normal text-muted-foreground">· {r.unit_label}</span></p>
                    <p className="text-xs text-muted-foreground">{r.reference} · {fmtDate(r.created_at, true)}</p>
                    {r.note ? <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">{r.note}</p> : null}
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                {isActive(r.status) ? (
                  <div className="mt-3 flex gap-2">
                    {next ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          void act(() => api.patch(`/service-requests/${r.id}`, { status: next, ...(next === "accepted" ? { assigned_to: user.id } : {}) }))
                        }
                      >
                        {NEXT_LABEL[next] ?? next}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void act(() => api.patch(`/service-requests/${r.id}`, { status: "cancelled" }), "Request cancelled")}>
                      Cancel
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
