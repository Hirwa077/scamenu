import { useState } from "react";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Loader2, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SiteLayout } from "@/components/site/site-layout";
import { http } from "@/lib/api";
import { startSession } from "@/lib/auth";
import { CATEGORIES, money } from "@/lib/domain";
import { plansQuery } from "@/lib/queries";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register your business — Scamenu" },
      { name: "description", content: "Register your hotel, restaurant, cafe or bar on Scamenu and create your owner account." },
      { property: "og:title", content: "Register your business — Scamenu" },
      { property: "og:description", content: "Register your hospitality business on Scamenu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(plansQuery),
  errorComponent: RegisterError,
  notFoundComponent: () => <SiteLayout><p className="p-16 text-center">Page not found.</p></SiteLayout>,
  component: Register,
});

function RegisterError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <SiteLayout>
      <div className="p-16 text-center">
        <p className="text-muted-foreground">The registration form could not be loaded.</p>
        <Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
      </div>
    </SiteLayout>
  );
}

const EMPTY = {
  category: "restaurant", businessName: "", description: "", phone: "", country: "Rwanda", city: "", address: "", website: "",
  registrationNumber: "", planId: "", fullName: "", email: "", password: "",
};

function Register() {
  const { data: plans } = useSuspenseQuery(plansQuery);
  const active = plans.filter((p) => p.is_active);
  const [form, setForm] = useState({ ...EMPTY, planId: active[0]?.id ?? "" });
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit() {
    if (!accepted) return setError("Please accept the terms and conditions to continue.");
    try {
      const { token } = await http.post<{ token: string }>("/auth/register", {
        email: form.email.trim().toLowerCase(),
        password: form.password,
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        businessName: form.businessName.trim(),
        category: form.category,
        description: form.description.trim(),
        country: form.country.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        website: form.website.trim(),
        registrationNumber: form.registrationNumber.trim(),
        planId: form.planId || undefined,
      });
      startSession(token);
    } catch (e) {
      return setError(e instanceof Error ? e.message : "Registration failed. Please try again.");
    }
    setDone(true);
  }

  if (done) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <CheckCircle2 className="mx-auto size-12 text-primary" />
          <h1 className="mt-5 text-3xl font-semibold">Registration received</h1>
          <p className="mt-3 text-muted-foreground">
            Your account for <strong>{form.email}</strong> is ready and you are signed in. Your business will show as awaiting
            approval until the Scamenu team activates it; you can set up your menu and tables in the meantime.
          </p>
          <Button asChild className="mt-6"><Link to="/app">Open my dashboard</Link></Button>
        </div>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold sm:text-4xl">Register your business</h1>
        <p className="mt-2 text-muted-foreground">Three short sections. Your account is reviewed before customers can order.</p>
        <form
          className="mt-8 space-y-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setBusy(true);
            try {
              await submit();
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset className="rounded-2xl border bg-card p-6 shadow-soft">
            <legend className="px-2 font-display text-lg font-semibold">1. Your business</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="r-category">Business category</Label>
                <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
                  <SelectTrigger id="r-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-name">Business name</Label>
                <Input id="r-name" required minLength={2} maxLength={120} value={form.businessName} onChange={set("businessName")} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="r-desc">Short description</Label>
                <Textarea id="r-desc" rows={2} maxLength={1000} value={form.description} onChange={set("description")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-phone">Phone number</Label>
                <Input id="r-phone" type="tel" required maxLength={40} value={form.phone} onChange={set("phone")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-website">Website (optional)</Label>
                <Input id="r-website" maxLength={200} value={form.website} onChange={set("website")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-country">Country</Label>
                <Input id="r-country" required maxLength={80} value={form.country} onChange={set("country")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-city">City</Label>
                <Input id="r-city" required maxLength={80} value={form.city} onChange={set("city")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-address">Physical address</Label>
                <Input id="r-address" maxLength={200} value={form.address} onChange={set("address")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-reg">Business registration number (optional)</Label>
                <Input id="r-reg" maxLength={80} value={form.registrationNumber} onChange={set("registrationNumber")} />
              </div>
            </div>
          </fieldset>

          {active.length > 0 ? (
            <fieldset className="rounded-2xl border bg-card p-6 shadow-soft">
              <legend className="px-2 font-display text-lg font-semibold">2. Your plan</legend>
              <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Subscription plan">
                {active.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    role="radio"
                    aria-checked={form.planId === p.id}
                    onClick={() => setForm((f) => ({ ...f, planId: p.id }))}
                    className={`rounded-xl border p-4 text-left transition-colors ${form.planId === p.id ? "border-primary bg-accent" : "hover:bg-muted"}`}
                  >
                    <p className="font-semibold">{p.name}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{money(p.price_monthly, p.currency)} / month</p>
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          <fieldset className="rounded-2xl border bg-card p-6 shadow-soft">
            <legend className="px-2 font-display text-lg font-semibold">{active.length > 0 ? "3" : "2"}. Owner account</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="r-full">Your full name</Label>
                <Input id="r-full" required minLength={2} maxLength={120} autoComplete="name" value={form.fullName} onChange={set("fullName")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-email">Email address</Label>
                <Input id="r-email" type="email" required autoComplete="email" value={form.email} onChange={set("email")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-password">Password</Label>
                <Input id="r-password" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set("password")} />
              </div>
            </div>
            <div className="mt-5 flex items-start gap-3">
              <Checkbox id="r-terms" checked={accepted} onCheckedChange={(c) => setAccepted(c === true)} className="mt-0.5" />
              <Label htmlFor="r-terms" className="text-sm font-normal leading-relaxed text-muted-foreground">
                I accept the <Link to="/terms" className="font-medium text-primary hover:underline">terms and conditions</Link> and the{" "}
                <Link to="/privacy" className="font-medium text-primary hover:underline">privacy policy</Link>.
              </Label>
            </div>
          </fieldset>

          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null} Submit registration
          </Button>
        </form>
      </div>
    </SiteLayout>
  );
}
