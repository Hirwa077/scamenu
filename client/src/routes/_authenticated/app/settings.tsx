import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AccountSettings } from "@/components/app/account-settings";
import { PageHeader, Panel } from "@/components/app/bits";
import { DeleteData } from "@/components/app/delete-data";
import { downloadDataUrl, menuUrl, QrImage, useQr } from "@/components/app/qr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { canDeleteBusinessData, CATEGORIES } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";

export const Route = createFileRoute("/_authenticated/app/settings")({
  head: () => ({ meta: [{ title: "Business settings — Scamenu" }] }),
  beforeLoad: managerOnly,
  component: SettingsPage,
});

const TEXT_FIELDS = [
  ["name", "Business name", true], ["email", "Email", false], ["phone", "Phone", false], ["website", "Website", false],
  ["country", "Country", false], ["city", "City", false], ["address", "Physical address", false],
  ["registration_number", "Business registration number", false], ["currency", "Currency code (for example RWF, USD)", true],
] as const;

function SettingsPage() {
  const { business, user, member } = Route.useRouteContext();
  const router = useRouter();
  const [form, setForm] = useState({
    name: business.name, email: business.email ?? "", phone: business.phone ?? "", website: business.website ?? "",
    country: business.country ?? "", city: business.city ?? "", address: business.address ?? "",
    registration_number: business.registration_number ?? "", currency: business.currency,
    description: business.description, category: business.category,
  });
  const [busy, setBusy] = useState(false);
  const url = menuUrl(business.qr_token);
  const { data: qr } = useQr(url, 1024);

  return (
    <>
      <PageHeader title="Business settings" description="Your business profile, your general QR code, your own account and your recorded data.">
        {canDeleteBusinessData(member.role) ? <Button variant="outline" asChild><a href="#delete-data">Delete recorded data</a></Button> : null}
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Business profile" className="lg:col-span-2">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const opt = (s: string) => s.trim() || null;
              const { error } = await api.patch(`/businesses/${business.id}`, {
                name: form.name.trim(), email: opt(form.email), phone: opt(form.phone), website: opt(form.website), country: opt(form.country),
                city: opt(form.city), address: opt(form.address), registration_number: opt(form.registration_number),
                currency: form.currency.trim().toUpperCase().slice(0, 5) || "RWF", description: form.description.trim(), category: form.category,
              });
              setBusy(false);
              if (error) return void toast.error(error.message || "Your changes could not be saved.");
              await router.invalidate();
              toast.success("Business profile saved");
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="b-category">Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger id="b-category"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {TEXT_FIELDS.map(([key, text, required]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`b-${key}`}>{text}</Label>
                <Input id={`b-${key}`} required={required} maxLength={200} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </div>
            ))}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="b-description">Description</Label>
              <Textarea id="b-description" rows={3} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null} Save business profile</Button>
            </div>
          </form>
        </Panel>
        <Panel title="General QR code">
          <p className="text-sm text-muted-foreground">Opens your menu and contact details without a table or room. Good for posters, flyers and your front door.</p>
          <QrImage url={url} className="mx-auto my-4 aspect-square w-44 rounded-lg border" />
          <Button variant="outline" className="w-full" disabled={!qr} onClick={() => (qr ? downloadDataUrl(qr, "scamenu-menu-qr.png") : null)}><Download /> Download</Button>
        </Panel>
      </div>
      <h2 className="mb-3 mt-8 text-xl font-semibold">Your account</h2>
      <AccountSettings userId={user.id} email={user.email} />
      {canDeleteBusinessData(member.role) ? <div id="delete-data"><DeleteData businessId={business.id} businessName={business.name} /></div> : null}
    </>
  );
}
