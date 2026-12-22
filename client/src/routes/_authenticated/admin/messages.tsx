import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Inbox, MailOpen, Trash2 } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { Confirm } from "@/components/app/confirm";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/domain";
import { contactMessagesQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  head: () => ({ meta: [{ title: "Contact messages — Scamenu" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(contactMessagesQuery),
  ...routeStates,
  component: MessagesPage,
});

function MessagesPage() {
  const { data: rows } = useSuspenseQuery(contactMessagesQuery);
  const act = useAction([["admin"]]);
  return (
    <>
      <PageHeader title="Contact messages" description="Messages sent from the contact form on the public website." />
      {rows.length === 0 ? (
        <EmptyState icon={Inbox} title="No messages yet" text="Messages from the Contact page will appear here, newest first." />
      ) : (
        <ul className="space-y-3">
          {rows.map((m) => (
            <li key={m.id} className="rounded-xl border bg-card p-4 shadow-soft">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{m.subject || "No subject"}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {m.name} · <a className="text-primary hover:underline" href={`mailto:${m.email}`}>{m.email}</a> · {fmtDate(m.created_at, true)}
                  </p>
                </div>
                {m.is_read ? null : <StatusBadge status="pending" text="New" />}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{m.message}</p>
              <div className="mt-3 flex gap-2">
                {m.is_read ? null : (
                  <Button variant="outline" size="sm" onClick={() => void act(() => api.patch(`/admin/messages/${m.id}`, { is_read: true }))}>
                    <MailOpen /> Mark as read
                  </Button>
                )}
                <Confirm
                  trigger={<Button variant="ghost" size="sm" className="text-destructive"><Trash2 /> Delete</Button>}
                  title="Delete this message?"
                  text="This cannot be undone."
                  action="Delete"
                  onConfirm={() => void act(() => api.delete(`/admin/messages/${m.id}`), "Message deleted")}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
