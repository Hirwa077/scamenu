import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { fmtDate, label } from "@/lib/domain";
import { activityQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/activity")({
  head: () => ({ meta: [{ title: "Activity log — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(activityQuery),
  ...routeStates,
  component: ActivityPage,
});

function ActivityPage() {
  const { data: rows } = useSuspenseQuery(activityQuery);
  return (
    <>
      <PageHeader title="Activity log" description="The latest 300 important actions across the platform." />
      {rows.length === 0 ? (
        <EmptyState icon={Activity} title="Nothing logged yet" text="Registrations, approvals, payments and account changes are recorded here." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-soft">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
              <span className="text-sm font-semibold">{label(r.action)}</span>
              <span className="min-w-0 text-sm text-muted-foreground">{r.details}{r.businesses?.name && !r.details.includes(r.businesses.name) ? ` · ${r.businesses.name}` : ""}</span>
              <span className="whitespace-nowrap text-xs text-muted-foreground">{fmtDate(r.created_at, true)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
