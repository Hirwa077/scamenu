import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Check, Layers, Pencil, Plus, Trash2 } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { Confirm } from "@/components/app/confirm";
import { bool, FormDialog, num, str, type Field, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { money, type Plan } from "@/lib/domain";
import { plansQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/plans")({
  head: () => ({ meta: [{ title: "Subscription plans — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(plansQuery),
  ...routeStates,
  component: PlansPage,
});

const FIELDS: Field[] = [
  { name: "name", label: "Plan name", required: true },
  { name: "description", label: "Short description", type: "textarea" },
  { name: "price", label: "Price per month", type: "number", required: true, min: 0, step: "0.01" },
  { name: "currency", label: "Currency", required: true },
  { name: "branches", label: "Branches allowed", type: "number", required: true, min: 1 },
  { name: "features", label: "Features (one per line)", type: "textarea" },
  { name: "order", label: "Position in the list", type: "number", min: 0 },
  { name: "active", label: "Offered to businesses", type: "switch" },
];

function toRow(v: Values) {
  return {
    name: str(v, "name"),
    description: str(v, "description"),
    price_monthly: num(v, "price"),
    currency: str(v, "currency").toUpperCase() || "RWF",
    max_branches: Math.max(1, Math.round(num(v, "branches"))),
    features: str(v, "features").split("\n").map((f) => f.trim()).filter(Boolean),
    sort_order: Math.round(num(v, "order")),
    is_active: bool(v, "active"),
  };
}

function PlansPage() {
  const { data: plans } = useSuspenseQuery(plansQuery);
  const [editing, setEditing] = useState<Plan | null>(null);
  const act = useAction([["plans"], ["admin"]]);

  return (
    <>
      <PageHeader title="Subscription plans" description="The plans businesses choose from. Prices and features are yours to set.">
        <FormDialog
          title="New plan"
          fields={FIELDS}
          initial={{ currency: "RWF", branches: "1", price: "0", order: String(plans.length + 1), active: true }}
          submitLabel="Create plan"
          trigger={<Button><Plus /> New plan</Button>}
          onSubmit={(v) => act(() => api.post(`/admin/plans`, toRow(v)), "Plan created")}
        />
      </PageHeader>
      {plans.length === 0 ? (
        <EmptyState icon={Layers} title="No plans yet" text="Create your first plan so businesses can subscribe." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-semibold">{p.name}</h2>
                <StatusBadge status={p.is_active ? "active" : "inactive"} text={p.is_active ? "Offered" : "Hidden"} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
              <p className="mt-3 font-display text-2xl font-semibold">{money(p.price_monthly, p.currency)}<span className="font-sans text-sm font-medium text-muted-foreground"> / month</span></p>
              <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                {[...p.features, p.max_branches === 1 ? "1 branch" : `Up to ${p.max_branches} branches`].map((f) => (
                  <li key={f} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2"><Check className="mt-0.5 size-4 text-success" />{f}</li>
                ))}
              </ul>
              <div className="mt-4 flex gap-2 border-t pt-4">
                <Button variant="outline" size="sm" onClick={() => setEditing(p)}><Pencil /> Edit</Button>
                <Confirm
                  trigger={<Button variant="ghost" size="sm" className="text-destructive"><Trash2 /> Delete</Button>}
                  title={`Delete ${p.name}?`}
                  text="Businesses on this plan will be left without a plan. Hide the plan instead if you only want to stop offering it."
                  action="Delete plan"
                  onConfirm={() => void act(() => api.delete(`/admin/plans/${p.id}`), "Plan deleted")}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <FormDialog
        key={editing?.id ?? "none"}
        open={editing !== null}
        onOpenChange={(o) => (o ? null : setEditing(null))}
        title="Edit plan"
        fields={FIELDS}
        initial={editing ? {
          name: editing.name, description: editing.description, price: String(editing.price_monthly), currency: editing.currency,
          branches: String(editing.max_branches), features: editing.features.join("\n"), order: String(editing.sort_order), active: editing.is_active,
        } : {}}
        onSubmit={(v) => (editing ? act(() => api.patch(`/admin/plans/${editing.id}`, toRow(v)), "Plan saved") : Promise.resolve(false))}
      />
    </>
  );
}
