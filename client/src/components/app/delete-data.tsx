import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, http } from "@/lib/api";
import { DELETABLE_DATA } from "@/lib/domain";
import { Panel } from "./bits";

type Summary = Record<string, { total: number; matching: number }>;
const RANGES = [
  { value: "all", label: "Everything", days: undefined },
  { value: "30", label: "Older than 30 days", days: 30 },
  { value: "90", label: "Older than 3 months", days: 90 },
  { value: "365", label: "Older than 1 year", days: 365 },
] as const;
const TIMED = ["orders", "reservations", "feedback"];

export function DeleteData({ businessId, businessName }: { businessId: string; businessName: string }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[]>(DELETABLE_DATA.map((d) => d.value));
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState<string>("all");
  const days = RANGES.find((r) => r.value === range)?.days;
  const { data: summary } = useQuery({
    queryKey: ["biz", businessId, "data-summary", days ?? "all"],
    queryFn: () => http.get<Summary>(`/businesses/${businessId}/data-summary${days ? `?older_than_days=${days}` : ""}`),
  });
  const count = (v: string) => {
    const c = summary?.[v];
    if (!c) return null;
    return days && TIMED.includes(v) ? c.matching : c.total;
  };
  const toDelete = picked.reduce((n, v) => n + (count(v) ?? 0), 0);
  const all = picked.length === DELETABLE_DATA.length && !days;
  const matches = typed.trim().toLowerCase() === businessName.trim().toLowerCase();

  async function run() {
    setBusy(true);
    const { error } = await api.post(`/businesses/${businessId}/delete-data`, { what: picked, ...(days ? { older_than_days: days } : {}) });
    if (error) {
      setBusy(false);
      return void toast.error(error.message);
    }
    await queryClient.invalidateQueries();
    setBusy(false);
    setOpen(false);
    setTyped("");
    toast.success(all ? "All data deleted" : "Selected data deleted");
  }

  return (
    <Panel title="Delete data" className="mt-8 border-destructive/40">
      <p className="text-sm text-muted-foreground">
        Erase the data of {businessName} for good. Your business account, team, branches and subscription stay. This cannot be undone.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Label htmlFor="del-range">Delete</Label>
        <Select value={range} onValueChange={setRange}>
          <SelectTrigger id="del-range" className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>{RANGES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
        </Select>
        {days ? <span className="text-xs text-muted-foreground">Applies to orders, requests, reservations and feedback. Menu and tables are always removed whole.</span> : null}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {DELETABLE_DATA.map((d) => (
          <div key={d.value} className="flex items-start gap-3">
            <Checkbox
              id={`del-${d.value}`}
              className="mt-0.5"
              checked={picked.includes(d.value)}
              onCheckedChange={(on) => setPicked(on === true ? [...picked, d.value] : picked.filter((v) => v !== d.value))}
            />
            <div className="min-w-0">
              <Label htmlFor={`del-${d.value}`}>{d.label}{count(d.value) !== null ? <span className="ml-1.5 font-normal text-muted-foreground">({count(d.value)} records)</span> : null}</Label>
              <p className="text-xs text-muted-foreground">{d.hint}</p>
            </div>
          </div>
        ))}
      </div>
      <Button variant="destructive" className="mt-5" disabled={picked.length === 0 || toDelete === 0} onClick={() => setOpen(true)}>
        <Trash2 /> {all ? "Delete all data" : "Delete selected data"}
      </Button>
      {summary && toDelete === 0 && picked.length > 0 ? <p className="mt-2 text-xs text-muted-foreground">There is nothing to delete for this choice.</p> : null}

      <Dialog open={open} onOpenChange={(o) => { if (!busy) { setOpen(o); setTyped(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{all ? "Delete all data?" : "Delete the selected data?"}</DialogTitle>
            <DialogDescription>
              This permanently erases: {DELETABLE_DATA.filter((d) => picked.includes(d.value)).map((d) => d.label.toLowerCase()).join(", ")}. {days ? `Only records ${RANGES.find((r) => r.value === range)?.label.toLowerCase()} are affected. ` : ""}About {toDelete} records. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="del-confirm">Type the business name “{businessName}” to confirm</Label>
            <Input id="del-confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={!matches || busy} onClick={() => void run()}>
              {busy ? <Loader2 className="animate-spin" /> : null} Delete for good
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
