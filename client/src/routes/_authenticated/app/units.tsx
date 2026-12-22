import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Download, ExternalLink, Pencil, Plus, Printer, QrCode, RefreshCw, Trash2, X } from "lucide-react";

import { EmptyState, PageHeader, StatusBadge } from "@/components/app/bits";
import { Confirm } from "@/components/app/confirm";
import { FormDialog, num, str, type Field, type Values } from "@/components/app/form-dialog";
import { downloadDataUrl, menuUrl, QrImage, useQr } from "@/components/app/qr";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { isLodging, label, money, type Unit } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { branchesQuery, unitsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/units")({
  head: () => ({ meta: [{ title: "Tables, rooms and QR codes — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(unitsQuery(context.business.id)),
      context.queryClient.ensureQueryData(branchesQuery(context.business.id)),
    ]);
  },
  ...routeStates,
  component: UnitsPage,
});

const ROOM_STATUS = ["available", "occupied", "reserved", "cleaning", "maintenance", "out_of_service"];
const TABLE_STATUS = ["available", "occupied", "reserved", "out_of_service"];

function UnitsPage() {
  const { business } = Route.useRouteContext();
  const { data: units } = useSuspenseQuery(unitsQuery(business.id));
  const { data: branches } = useSuspenseQuery(branchesQuery(business.id));
  const [kind, setKind] = useState<"table" | "room">(isLodging(business.category) ? "room" : "table");
  const [editing, setEditing] = useState<Unit | null>(null);
  const [qrId, setQrId] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const act = useAction([["biz", business.id]]);
  const shown = units.filter((u) => u.kind === kind);
  const qrUnit = units.find((u) => u.id === qrId) ?? null;
  const noun = kind === "room" ? "Room" : "Table";
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? "";

  const fields: Field[] = [
    { name: "label", label: `${noun} number or name`, required: true, placeholder: kind === "room" ? "101" : "5" },
    { name: "branch", label: "Branch", type: "select", required: true, options: branches.map((b) => ({ value: b.id, label: b.name })) },
    ...(kind === "room"
      ? ([
          { name: "category", label: "Room category", placeholder: "Standard, Deluxe, Suite…" },
          { name: "price", label: `Price per night (${business.currency})`, type: "number", min: 0, step: "0.01" },
        ] satisfies Field[])
      : []),
    { name: "capacity", label: kind === "room" ? "Sleeps" : "Seats", type: "number", required: true, min: 1 },
    { name: "status", label: "Status", type: "select", required: true, options: (kind === "room" ? ROOM_STATUS : TABLE_STATUS).map((s) => ({ value: s, label: label(s) })) },
  ];
  const toRow = (v: Values) => ({
    business_id: business.id, kind, label: str(v, "label"), branch_id: str(v, "branch"), category: str(v, "category") || null,
    price: num(v, "price"), capacity: Math.max(1, Math.round(num(v, "capacity"))), status: str(v, "status"),
  });

  if (printing) {
    return (
      <div>
        <div className="no-print mb-6 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Print {kind === "room" ? "room" : "table"} QR codes</h1>
          <div className="flex gap-2">
            <Button onClick={() => window.print()}><Printer /> Print</Button>
            <Button variant="outline" onClick={() => setPrinting(false)}><X /> Close</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {shown.filter((u) => u.qr_active).map((u) => (
            <div key={u.id} className="break-inside-avoid rounded-xl border bg-white p-4 text-center">
              <p className="font-display text-lg font-semibold text-black">{business.name}</p>
              <QrImage url={menuUrl(u.qr_token)} className="mx-auto my-2 aspect-square w-full max-w-48" />
              <p className="text-base font-bold text-black">{noun} {u.label}</p>
              <p className="text-xs text-neutral-600">Scan to {kind === "room" ? "request room service" : "see the menu and order"}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader title={isLodging(business.category) ? "Tables, rooms and QR codes" : "Tables and QR codes"} description={isLodging(business.category) ? "Every table and room has its own QR code. Guests scan it to order or ask for service." : "Every table has its own QR code. Guests scan it to see the menu and order."}>
        {shown.some((u) => u.qr_active) ? <Button variant="outline" onClick={() => setPrinting(true)}><Printer /> Print all</Button> : null}
        {branches.length > 0 ? (
          <FormDialog
            key={kind}
            title={`Add a ${noun.toLowerCase()}`}
            fields={fields}
            initial={{ branch: branches[0]?.id ?? "", capacity: "2", status: "available", price: "0" }}
            trigger={<Button><Plus /> Add {noun.toLowerCase()}</Button>}
            onSubmit={(v) => act(() => api.post(`/businesses/${business.id}/units`, toRow(v)), `${noun} added`)}
          />
        ) : null}
      </PageHeader>
      {isLodging(business.category) ? (
        <Tabs value={kind} onValueChange={(v) => setKind(v === "room" ? "room" : "table")} className="mb-5">
          <TabsList>
            <TabsTrigger value="table">Tables ({units.filter((u) => u.kind === "table").length})</TabsTrigger>
            <TabsTrigger value="room">Rooms ({units.filter((u) => u.kind === "room").length})</TabsTrigger>
          </TabsList>
        </Tabs>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState icon={QrCode} title={`No ${noun.toLowerCase()}s yet`} text={`Add a ${noun.toLowerCase()} and its QR code is created for you.`} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((u) => (
            <div key={u.id} className="rounded-xl border bg-card p-4 shadow-soft">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-sans text-lg font-bold tracking-normal">{noun} {u.label}</h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {[branchName(u.branch_id), u.category, `${u.capacity} ${kind === "room" ? "guests" : "seats"}`].filter(Boolean).join(" · ")}
                  </p>
                  {kind === "room" && u.price > 0 ? <p className="text-xs font-semibold text-primary">{money(u.price, business.currency)} / night</p> : null}
                </div>
                <StatusBadge status={u.status} />
              </div>
              <div className="mt-3 flex items-center gap-1 border-t pt-3">
                <Button size="sm" variant="outline" onClick={() => setQrId(u.id)}><QrCode /> QR code</Button>
                {u.qr_active ? null : <span className="text-xs font-semibold text-destructive">Off</span>}
                <Button size="icon" variant="ghost" className="ml-auto" aria-label={`Edit ${noun} ${u.label}`} onClick={() => setEditing(u)}><Pencil /></Button>
                <Confirm
                  trigger={<Button size="icon" variant="ghost" className="text-destructive" aria-label={`Delete ${noun} ${u.label}`}><Trash2 /></Button>}
                  title={`Delete ${noun} ${u.label}?`}
                  text="Its QR code will stop working. Past orders are kept."
                  action="Delete"
                  onConfirm={() => void act(() => api.delete(`/units/${u.id}`), `${noun} deleted`)}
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
        title={`Edit ${noun.toLowerCase()}`}
        fields={fields}
        initial={editing ? { label: editing.label, branch: editing.branch_id, category: editing.category ?? "", price: String(editing.price), capacity: String(editing.capacity), status: editing.status } : {}}
        onSubmit={(v) => (editing ? act(() => api.patch(`/units/${editing.id}`, toRow(v)), `${noun} saved`) : Promise.resolve(false))}
      />
      <Dialog open={qrUnit !== null} onOpenChange={(o) => (o ? null : setQrId(null))}>
        <DialogContent className="sm:max-w-sm">
          {qrUnit ? (
            <QrPanel
              unit={qrUnit}
              noun={noun}
              onToggle={(on) => void act(() => api.patch(`/units/${qrUnit.id}`, { qr_active: on }), on ? "QR code switched on" : "QR code switched off")}
              onRegenerate={() => void act(() => api.patch(`/units/${qrUnit.id}`, { regenerate_qr: true }), "New QR code created. Print and replace the old one.")}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function QrPanel({ unit, noun, onToggle, onRegenerate }: { unit: Unit; noun: string; onToggle: (on: boolean) => void; onRegenerate: () => void }) {
  const url = menuUrl(unit.qr_token);
  const { data } = useQr(url, 1024);
  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">{noun} {unit.label}</DialogTitle>
        <DialogDescription>Scanned {unit.qr_scans} time{unit.qr_scans === 1 ? "" : "s"}.</DialogDescription>
      </DialogHeader>
      <QrImage url={url} className={`mx-auto aspect-square w-56 rounded-lg border ${unit.qr_active ? "" : "opacity-30"}`} />
      <a href={url} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 break-all text-center text-xs text-primary hover:underline">
        <ExternalLink className="size-3 shrink-0" /> Open the guest page
      </a>
      <label className="flex items-center justify-between gap-4 rounded-lg border p-3 text-sm">
        <span>QR code is {unit.qr_active ? "on" : "off"}</span>
        <Switch checked={unit.qr_active} onCheckedChange={onToggle} aria-label="QR code active" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={!data} onClick={() => (data ? downloadDataUrl(data, `scamenu-${noun.toLowerCase()}-${unit.label}.png`) : null)}><Download /> Download</Button>
        <Confirm
          trigger={<Button variant="outline"><RefreshCw /> Replace</Button>}
          title="Replace this QR code?"
          text="The printed code will stop working immediately. You will need to print the new one."
          action="Replace code"
          onConfirm={onRegenerate}
        />
      </div>
    </>
  );
}
