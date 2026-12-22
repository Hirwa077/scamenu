import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, label } from "@/lib/domain";
import { ticketMessagesQuery } from "@/lib/queries";
import { StatusBadge } from "./bits";

type Ticket = { id: string; business_id: string; subject: string; category: string; status: string };

export function TicketDialog({ ticket, onClose, userId, authorName, isStaff, canWrite }: {
  ticket: Ticket | null; onClose: () => void; userId: string; authorName: string; isStaff: boolean; canWrite: boolean;
}) {
  return (
    <Dialog open={ticket !== null} onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {ticket ? <Thread ticket={ticket} userId={userId} authorName={authorName} isStaff={isStaff} canWrite={canWrite} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Thread({ ticket, userId, authorName, isStaff, canWrite }: { ticket: Ticket; userId: string; authorName: string; isStaff: boolean; canWrite: boolean }) {
  const { data: messages, isPending } = useQuery(ticketMessagesQuery(ticket.id));
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(ticket.status);
  const act = useAction([["tickets"]]);

  async function setTicketStatus(next: string) {
    if (await act(() => api.patch(`/tickets/${ticket.id}`, { status: next }), `Ticket marked ${label(next).toLowerCase()}`)) setStatus(next);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">{ticket.subject}</DialogTitle>
        <DialogDescription asChild>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} /> <span>{label(ticket.category)}</span>
          </div>
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        {isPending ? <p className="text-sm text-muted-foreground">Loading conversation…</p> : null}
        {(messages ?? []).map((m) => (
          <div key={m.id} className={`rounded-xl px-4 py-3 text-sm ${m.is_staff ? "bg-accent" : "bg-muted"}`}>
            <p className="text-xs font-semibold text-muted-foreground">
              {m.is_staff ? "Scamenu support" : m.author_name || "Business"} · {fmtDate(m.created_at, true)}
            </p>
            <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
          </div>
        ))}
      </div>
      {canWrite && status !== "closed" ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!body.trim()) return;
            setBusy(true);
            const ok = await act(() =>
              api.post(`/tickets/${ticket.id}/messages`, { body: body.trim() }),
            );
            if (ok && isStaff && status === "open") await setTicketStatus("in_progress");
            if (ok) setBody("");
            setBusy(false);
          }}
        >
          <Textarea aria-label="Reply" placeholder="Write a reply…" rows={3} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="flex flex-wrap justify-between gap-2">
            <div className="flex gap-2">
              {isStaff && status !== "resolved" ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setTicketStatus("resolved")}>Mark resolved</Button>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => setTicketStatus("closed")}>Close ticket</Button>
            </div>
            <Button type="submit" size="sm" disabled={busy || !body.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : <Send />} Send reply
            </Button>
          </div>
        </form>
      ) : status === "closed" ? (
        <p className="text-sm text-muted-foreground">This ticket is closed.</p>
      ) : null}
    </>
  );
}
