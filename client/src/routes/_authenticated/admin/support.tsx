import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { routeStates } from "@/components/app/route-states";
import { TicketDialog } from "@/components/app/tickets";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, label } from "@/lib/domain";
import { adminTicketsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/support")({
  head: () => ({ meta: [{ title: "Support tickets — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminTicketsQuery),
  ...routeStates,
  component: SupportPage,
});

function SupportPage() {
  const { user } = Route.useRouteContext();
  const { data: tickets } = useSuspenseQuery(adminTicketsQuery);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = tickets.find((t) => t.id === openId) ?? null;
  return (
    <>
      <PageHeader title="Support tickets" description="Questions and problems raised by registered businesses." />
      {tickets.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="No tickets" text="Tickets from businesses will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Subject</TableHead><TableHead>Business</TableHead><TableHead>Category</TableHead><TableHead>Status</TableHead><TableHead>Last update</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {tickets.map((t) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpenId(t.id)}>
                  <TableCell><button className="text-left font-semibold hover:underline">{t.subject}</button></TableCell>
                  <TableCell>{t.businesses?.name ?? "—"}</TableCell>
                  <TableCell>{label(t.category)}</TableCell>
                  <TableCell><StatusBadge status={t.status} /></TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(t.updated_at, true)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <TicketDialog key={openId ?? "none"} ticket={open} onClose={() => setOpenId(null)} userId={user.id} authorName="Scamenu support" isStaff canWrite />
    </>
  );
}
