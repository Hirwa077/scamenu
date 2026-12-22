import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { LifeBuoy, Plus } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { FormDialog, str, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { TicketDialog } from "@/components/app/tickets";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { fmtDate, label } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { businessTicketsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/support")({
  head: () => ({ meta: [{ title: "Support — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: ({ context }) => context.queryClient.ensureQueryData(businessTicketsQuery(context.business.id)),
  ...routeStates,
  component: SupportPage,
});

const CATEGORIES = ["general", "account", "billing", "technical", "other"].map((c) => ({ value: c, label: label(c) }));

function SupportPage() {
  const { business, user, member } = Route.useRouteContext();
  const { data: tickets } = useSuspenseQuery(businessTicketsQuery(business.id));
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = tickets.find((t) => t.id === openId) ?? null;

  async function create(v: Values) {
    const { error } = await api.post(`/businesses/${business.id}/tickets`, { subject: str(v, "subject"), category: str(v, "category"), message: str(v, "message") });
    if (error) {
      toast.error(error.message);
      return false;
    }
    await qc.invalidateQueries({ queryKey: ["tickets"] });
    toast.success("Ticket sent to the Scamenu team");
    return true;
  }

  return (
    <>
      <PageHeader title="Support" description="Ask the Scamenu team for help with your account, billing or a problem.">
        <FormDialog
          title="New support ticket"
          fields={[
            { name: "subject", label: "Subject", required: true },
            { name: "category", label: "Category", type: "select", required: true, options: CATEGORIES },
            { name: "message", label: "How can we help?", type: "textarea", required: true },
          ]}
          initial={{ category: "general" }}
          submitLabel="Send ticket"
          trigger={<Button><Plus /> New ticket</Button>}
          onSubmit={create}
        />
      </PageHeader>
      {tickets.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="No tickets yet" text="Open a ticket and the Scamenu team will reply here." />
      ) : (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id}>
              <button onClick={() => setOpenId(t.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-soft hover:bg-accent/40">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{t.subject}</span>
                  <span className="block text-xs text-muted-foreground">{label(t.category)} · updated {fmtDate(t.updated_at, true)}</span>
                </span>
                <StatusBadge status={t.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <TicketDialog key={openId ?? "none"} ticket={open} onClose={() => setOpenId(null)} userId={user.id} authorName={member.name || business.name} isStaff={false} canWrite />
    </>
  );
}
