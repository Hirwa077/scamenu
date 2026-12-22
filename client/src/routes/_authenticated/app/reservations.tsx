import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, Pencil, Plus } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { FormDialog, num, str, type Field, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { fmtDate, isLodging, type Reservation } from "@/lib/domain";
import { fromLocalInput, toLocalInput } from "@/lib/guards";
import { reservationsQuery, unitsQuery } from "@/lib/queries";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/app/reservations")({
  head: () => ({ meta: [{ title: "Reservations — Scamenu" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(reservationsQuery(context.business.id)),
      context.queryClient.ensureQueryData(unitsQuery(context.business.id)),
    ]);
  },
  ...routeStates,
  component: ReservationsPage,
});

const STATUS = ["pending", "confirmed", "checked_in", "completed", "cancelled"].map((s) => ({
  value: s, label: s === "checked_in" ? "Checked in" : s.charAt(0).toUpperCase() + s.slice(1),
}));

function ReservationsPage() {
  const { business } = Route.useRouteContext();
  const { data: rows } = useSuspenseQuery(reservationsQuery(business.id));
  const { data: units } = useSuspenseQuery(unitsQuery(business.id));
  const lodging = isLodging(business.category);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const act = useAction([["biz", business.id]]);
  const unitName = (id: string | null) => {
    const u = units.find((x) => x.id === id);
    return u ? `${u.kind === "room" ? "Room" : "Table"} ${u.label}` : "Not assigned";
  };

  const fields: Field[] = [
    { name: "name", label: "Guest name", required: true },
    { name: "phone", label: "Phone", type: "tel" },
    { name: "email", label: "Email", type: "email" },
    { name: "party", label: "Number of guests", type: "number", required: true, min: 1 },
    { name: "starts", label: lodging ? "Arrival / check-in" : "Reservation time", type: "datetime", required: true },
    { name: "ends", label: lodging ? "Departure / check-out (optional)" : "End time (optional)", type: "datetime" },
    { name: "unit", label: lodging ? "Table or room" : "Table", type: "select", placeholder: "Not assigned", options: units.filter((u) => lodging || u.kind === "table").map((u) => ({ value: u.id, label: `${u.kind === "room" ? "Room" : "Table"} ${u.label}` })) },
    { name: "status", label: "Status", type: "select", required: true, options: STATUS },
    { name: "note", label: "Note", type: "textarea" },
  ];

  function toRow(v: Values) {
    const starts = fromLocalInput(str(v, "starts"));
    if (!starts) return null;
    const unitId = str(v, "unit") || null;
    return {
      business_id: business.id,
      customer_name: str(v, "name"), phone: str(v, "phone") || null, email: str(v, "email") || null,
      party_size: Math.max(1, Math.round(num(v, "party"))), starts_at: starts, ends_at: fromLocalInput(str(v, "ends")),
      unit_id: unitId, branch_id: units.find((u) => u.id === unitId)?.branch_id ?? null, status: str(v, "status"), note: str(v, "note") || null,
    };
  }

  async function save(v: Values, id?: string) {
    const row = toRow(v);
    if (!row) {
      toast.error("Please choose a valid arrival date and time.");
      return false;
    }
    if (row.ends_at && row.ends_at <= row.starts_at) {
      toast.error("Departure must be after arrival.");
      return false;
    }
    return act(() => (id ? api.patch(`/reservations/${id}`, row) : api.post(`/businesses/${business.id}/reservations`, row)), "Reservation saved");
  }

  return (
    <>
      <PageHeader title="Reservations" description={lodging ? "Table and room bookings, with their status." : "Table bookings, with their status."}>
        <FormDialog
          title="New reservation"
          fields={fields}
          initial={{ party: "2", status: "confirmed" }}
          trigger={<Button><Plus /> New reservation</Button>}
          onSubmit={(v) => save(v)}
        />
      </PageHeader>
      {rows.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No reservations yet" text="Add a booking when a guest calls or walks in." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Guest</TableHead><TableHead>When</TableHead><TableHead>Guests</TableHead><TableHead>{lodging ? "Table / room" : "Table"}</TableHead><TableHead>Status</TableHead><TableHead className="w-10" /></TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <p className="font-semibold">{r.customer_name}</p>
                    <p className="text-xs text-muted-foreground">{r.phone ?? r.email ?? ""}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(r.starts_at, true)}{r.ends_at ? <p className="text-xs text-muted-foreground">until {fmtDate(r.ends_at, true)}</p> : null}</TableCell>
                  <TableCell>{r.party_size}</TableCell>
                  <TableCell>{unitName(r.unit_id)}</TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell><Button variant="ghost" size="icon" aria-label={`Edit reservation for ${r.customer_name}`} onClick={() => setEditing(r)}><Pencil /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <FormDialog
        key={editing?.id ?? "none"}
        open={editing !== null}
        onOpenChange={(o) => (o ? null : setEditing(null))}
        title="Edit reservation"
        fields={fields}
        initial={editing ? {
          name: editing.customer_name, phone: editing.phone ?? "", email: editing.email ?? "", party: String(editing.party_size),
          starts: toLocalInput(editing.starts_at), ends: toLocalInput(editing.ends_at), unit: editing.unit_id ?? "", status: editing.status, note: editing.note ?? "",
        } : {}}
        onSubmit={(v) => (editing ? save(v, editing.id) : Promise.resolve(false))}
      />
    </>
  );
}
