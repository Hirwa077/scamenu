import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MessageSquareHeart, Star } from "lucide-react";

import { EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/app/bits";
import { FormDialog, str } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, label, type Feedback } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { dashboardQuery, feedbackQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/feedback")({
  head: () => ({ meta: [{ title: "Feedback — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(feedbackQuery(context.business.id)),
      context.queryClient.ensureQueryData(dashboardQuery(context.business.id)),
    ]);
  },
  ...routeStates,
  component: FeedbackPage,
});

function FeedbackPage() {
  const { business } = Route.useRouteContext();
  const { data: rows } = useSuspenseQuery(feedbackQuery(business.id));
  const { data: d } = useSuspenseQuery(dashboardQuery(business.id));
  const [replying, setReplying] = useState<Feedback | null>(null);
  const act = useAction([["biz", business.id]]);
  return (
    <>
      <PageHeader title="Customer feedback" description="Ratings, reviews and complaints sent by your guests from the QR page." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Average rating" value={d.rating_avg === null ? "—" : `${d.rating_avg} / 5`} icon={Star} />
        <StatCard label="Reviews" value={d.rating_count} />
        <StatCard label="Complaints (latest 300)" value={rows.filter((r) => r.kind === "complaint").length} />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={MessageSquareHeart} title="No feedback yet" text="Guests can rate their experience from the page your QR codes open." />
      ) : (
        <ul className="space-y-3">
          {rows.map((f) => (
            <li key={f.id} className="rounded-xl border bg-card p-4 shadow-soft">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex" aria-label={`${f.rating} out of 5`}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= f.rating ? "fill-brand text-brand" : "text-border"}`} />)}
                </span>
                <StatusBadge status={f.kind === "complaint" ? "cancelled" : "confirmed"} text={label(f.kind)} />
                <span className="text-xs text-muted-foreground">{[f.customer_name, f.unit_label, fmtDate(f.created_at, true)].filter(Boolean).join(" · ")}</span>
              </div>
              {f.comment ? <p className="mt-2 whitespace-pre-wrap text-sm">{f.comment}</p> : null}
              {f.response ? (
                <p className="mt-3 rounded-lg bg-accent px-3 py-2 text-sm"><strong>Your reply:</strong> {f.response}</p>
              ) : null}
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReplying(f)}>{f.response ? "Edit reply" : "Reply"}</Button>
            </li>
          ))}
        </ul>
      )}
      <FormDialog
        key={replying?.id ?? "none"}
        open={replying !== null}
        onOpenChange={(o) => (o ? null : setReplying(null))}
        title="Your reply"
        description="Kept with this feedback as your business's response."
        fields={[{ name: "response", label: "Reply", type: "textarea", required: true }]}
        initial={{ response: replying?.response ?? "" }}
        onSubmit={(v) => (replying ? act(() => api.patch(`/feedback/${replying.id}`, { response: str(v, "response"), responded_at: new Date().toISOString() }), "Reply saved") : Promise.resolve(false))}
      />
    </>
  );
}
