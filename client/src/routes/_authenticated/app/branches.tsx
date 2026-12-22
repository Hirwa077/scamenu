import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MapPin, Pencil, Plus } from "lucide-react";

import { PageHeader, StatusBadge } from "@/components/app/bits";
import { bool, FormDialog, str, type Field, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { isLodging, type Branch } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { branchesQuery, plansQuery, teamQuery, unitsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/branches")({
  head: () => ({ meta: [{ title: "Branches — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: async ({ context }) => {
    const b = context.business.id;
    await Promise.all([branchesQuery(b), unitsQuery(b), teamQuery(b), plansQuery].map((q) => context.queryClient.ensureQueryData(q as typeof plansQuery)));
  },
  ...routeStates,
  component: BranchesPage,
});

const FIELDS: Field[] = [
  { name: "name", label: "Branch name", required: true, placeholder: "Kigali city centre" },
  { name: "city", label: "City" },
  { name: "address", label: "Address" },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "active", label: "Branch is open", type: "switch" },
];

function BranchesPage() {
  const { business } = Route.useRouteContext();
  const { data: branches } = useSuspenseQuery(branchesQuery(business.id));
  const { data: units } = useSuspenseQuery(unitsQuery(business.id));
  const { data: team } = useSuspenseQuery(teamQuery(business.id));
  const { data: plans } = useSuspenseQuery(plansQuery);
  const [editing, setEditing] = useState<Branch | null>(null);
  const act = useAction([["biz", business.id]]);
  const limit = plans.find((p) => p.id === business.plan_id)?.max_branches ?? 1;
  const toRow = (v: Values) => ({
    business_id: business.id, name: str(v, "name"), city: str(v, "city") || null, address: str(v, "address") || null,
    phone: str(v, "phone") || null, is_active: bool(v, "active"),
  });

  return (
    <>
      <PageHeader title="Branches" description={`Your locations. Your plan allows ${limit} branch${limit === 1 ? "" : "es"}; you have ${branches.length}.`}>
        {branches.length < limit ? (
          <FormDialog
            title="New branch"
            fields={FIELDS}
            initial={{ active: true }}
            trigger={<Button><Plus /> New branch</Button>}
            onSubmit={(v) => act(() => api.post(`/businesses/${business.id}/branches`, toRow(v)), "Branch added")}
          />
        ) : null}
      </PageHeader>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {branches.map((b) => {
          const mine = units.filter((u) => u.branch_id === b.id);
          return (
            <div key={b.id} className="rounded-xl border bg-card p-5 shadow-soft">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <h2 className="truncate text-xl font-semibold">{b.name}</h2>
                <StatusBadge status={b.is_active ? "active" : "inactive"} text={b.is_active ? "Open" : "Closed"} />
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" /> {[b.address, b.city].filter(Boolean).join(", ") || "No address yet"}
              </p>
              <dl className="mt-4 flex gap-2 text-center [&>div]:flex-1">
                {(
                  [
                    ["Tables", mine.filter((u) => u.kind === "table").length],
                    ...(isLodging(business.category) ? ([["Rooms", mine.filter((u) => u.kind === "room").length]] as const) : []),
                    ["Staff", team.filter((m) => m.branch_id === b.id).length],
                  ] as const
                ).map(([k, n]) => (
                  <div key={k} className="rounded-lg bg-muted py-2">
                    <dd className="font-display text-xl font-semibold">{n}</dd>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                  </div>
                ))}
              </dl>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => setEditing(b)}><Pencil /> Edit</Button>
            </div>
          );
        })}
      </div>
      {branches.length >= limit ? (
        <p className="mt-5 text-sm text-muted-foreground">You have reached your plan's branch limit. Ask for a bigger plan on the Subscription page to add more.</p>
      ) : null}
      <FormDialog
        key={editing?.id ?? "none"}
        open={editing !== null}
        onOpenChange={(o) => (o ? null : setEditing(null))}
        title="Edit branch"
        fields={FIELDS}
        initial={editing ? { name: editing.name, city: editing.city ?? "", address: editing.address ?? "", phone: editing.phone ?? "", active: editing.is_active } : {}}
        onSubmit={(v) => (editing ? act(() => api.patch(`/branches/${editing.id}`, toRow(v)), "Branch saved") : Promise.resolve(false))}
      />
    </>
  );
}
