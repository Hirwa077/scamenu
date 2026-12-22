import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export type Field = {
  name: string;
  label: string;
  type?: "text" | "number" | "textarea" | "select" | "switch" | "datetime" | "password" | "email" | "tel";
  options?: readonly { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  min?: number;
  step?: string;
  minLength?: number;
};
export type Values = Record<string, string | boolean>;

/** Sentinel for "no choice" in selects, since an empty string cannot be an option value. */
export const NONE = "__none";

export function str(v: Values, key: string): string {
  const x = v[key];
  return typeof x === "string" ? (x === NONE ? "" : x.trim()) : "";
}
export function num(v: Values, key: string): number {
  const n = Number(str(v, key));
  return Number.isFinite(n) ? n : 0;
}
export function bool(v: Values, key: string): boolean {
  return v[key] === true;
}

type Props = {
  title: string;
  description?: string;
  fields: Field[];
  initial?: Values;
  submitLabel?: string;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Return true to close the dialog. */
  onSubmit: (values: Values) => Promise<boolean>;
};

function defaults(fields: Field[], initial?: Values): Values {
  const v: Values = {};
  for (const f of fields) v[f.name] = initial?.[f.name] ?? (f.type === "switch" ? false : f.type === "select" ? (f.required ? (f.options?.[0]?.value ?? "") : NONE) : "");
  return v;
}

export function FormDialog({ title, description, fields, initial, submitLabel = "Save", trigger, open, onOpenChange, onSubmit }: Props) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const setOpen = (o: boolean) => (onOpenChange ? onOpenChange(o) : setInner(o));
  const [values, setValues] = useState<Values>(() => defaults(fields, initial));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) setValues(defaults(fields, initial));
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const set = (name: string, value: string | boolean) => setValues((v) => ({ ...v, [name]: value }));

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              if (await onSubmit(values)) setOpen(false);
            } finally {
              setBusy(false);
            }
          }}
        >
          {fields.map((f) => {
            const id = `f-${f.name}`;
            const value = values[f.name];
            const text = typeof value === "string" ? value : "";
            return (
              <div key={f.name} className={f.type === "switch" ? "flex items-center justify-between gap-4 rounded-lg border p-3" : "space-y-1.5"}>
                <Label htmlFor={id}>{f.label}</Label>
                {f.type === "switch" ? (
                  <Switch id={id} checked={value === true} onCheckedChange={(c) => set(f.name, c)} />
                ) : f.type === "textarea" ? (
                  <Textarea id={id} value={text} required={f.required} placeholder={f.placeholder} rows={3} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === "select" ? (
                  <Select value={text || NONE} onValueChange={(v) => set(f.name, v)}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {f.required ? null : <SelectItem value={NONE}>{f.placeholder ?? "None"}</SelectItem>}
                      {(f.options ?? []).map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={id}
                    type={f.type === "datetime" ? "datetime-local" : (f.type ?? "text")}
                    value={text}
                    required={f.required}
                    placeholder={f.placeholder}
                    min={f.min}
                    step={f.step}
                    minLength={f.minLength}
                    autoComplete={f.type === "password" ? "new-password" : "off"}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
                {f.help ? <p className="text-xs text-muted-foreground">{f.help}</p> : null}
              </div>
            );
          })}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
