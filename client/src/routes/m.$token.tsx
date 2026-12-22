import { useMemo, useState } from "react";
import { createFileRoute, notFound, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { BellRing, CheckCircle2, Loader2, MapPin, Minus, Phone, Plus, ShoppingBag, Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { money } from "@/lib/domain";
import { getMenu, placeOrder, requestService, sendFeedback } from "@/lib/public";
import { assetUrl } from "@/lib/api";

const menuQuery = (token: string) =>
  queryOptions({
    queryKey: ["public-menu", token],
    queryFn: async () => {
      const data = await getMenu({ data: { token } });
      if (!data) throw notFound();
      return data;
    },
    staleTime: 30_000,
  });

export const Route = createFileRoute("/m/$token")({
  loader: ({ context, params }) => {
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(params.token)) throw notFound();
    return context.queryClient.ensureQueryData(menuQuery(params.token));
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.business.name} — menu and service` },
          { name: "description", content: `Browse the menu and order from ${loaderData.business.name}.` },
          { property: "og:title", content: `${loaderData.business.name} — menu and service` },
          { property: "og:description", content: `Browse the menu and order from ${loaderData.business.name}.` },
          { property: "og:type", content: "website" },
          { name: "twitter:card", content: "summary" },
          { name: "robots", content: "noindex" },
        ]
      : [{ title: "Menu — Scamenu" }, { name: "robots", content: "noindex" }],
  }),
  errorComponent: MenuError,
  notFoundComponent: () => (
    <Shell>
      <h1 className="text-2xl font-semibold">This QR code is not active</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may have been replaced or switched off. Please ask a member of staff for help.</p>
    </Shell>
  ),
  component: GuestPage,
});

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-6 text-center"><div className="max-w-sm">{children}</div></div>;
}

function MenuError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <Shell>
      <h1 className="text-2xl font-semibold">The menu didn't load</h1>
      <p className="mt-2 text-sm text-muted-foreground">Check your connection and try again.</p>
      <Button className="mt-5" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
    </Shell>
  );
}

function GuestPage() {
  const { token } = Route.useParams();
  const { data } = useSuspenseQuery(menuQuery(token));
  const navigate = useNavigate();
  const order = placeOrder;
  const request = requestService;
  const { business, unit, categories } = data;
  const canOrder = business.open && unit !== null;
  const isRoom = unit?.kind === "room";

  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [service, setService] = useState<string | null>(null);
  const [serviceNote, setServiceNote] = useState("");

  const items = useMemo(() => categories.flatMap((c) => c.items), [categories]);
  const lines = items.filter((i) => (cart[i.id] ?? 0) > 0).map((i) => ({ ...i, quantity: cart[i.id] ?? 0 }));
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const total = lines.reduce((s, l) => s + l.quantity * l.price, 0);
  const change = (id: string, by: number) =>
    setCart((c) => {
      const next = Math.max(0, Math.min(99, (c[id] ?? 0) + by));
      const copy = { ...c };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });

  const orderMutation = useMutation({
    mutationFn: () => order({ data: { token, items: lines.map((l) => ({ id: l.id, quantity: l.quantity })), customerName: name, note } }),
    onSuccess: (res) => {
      if (!res.ok) return void toast.error(res.error);
      void navigate({ to: "/track/$token", params: { token: res.trackingToken } });
    },
    onError: () => toast.error("Your order could not be sent. Please try again."),
  });
  const requestMutation = useMutation({
    mutationFn: (serviceType: string) => request({ data: { token, serviceType, note: serviceNote } }),
    onSuccess: (res) => {
      if (!res.ok) return void toast.error(res.error);
      void navigate({ to: "/track/$token", params: { token: res.trackingToken } });
    },
    onError: () => toast.error("Your request could not be sent. Please try again."),
  });

  return (
    <div className="min-h-screen bg-background pb-28">
      <header className="bg-sidebar px-5 pb-6 pt-8 text-sidebar-foreground">
        <div className="mx-auto max-w-2xl">
          {unit ? (
            <p className="inline-flex rounded-full bg-brand px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand-foreground">
              {isRoom ? "Room" : "Table"} {unit.label}
            </p>
          ) : null}
          <h1 className="mt-3 text-3xl font-semibold">{business.name}</h1>
          {business.description ? <p className="mt-1.5 text-sm text-sidebar-foreground/75">{business.description}</p> : null}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sidebar-foreground/75">
            {business.address || business.city ? (
              <span className="flex items-center gap-1"><MapPin className="size-3.5" />{[business.address, business.city].filter(Boolean).join(", ")}</span>
            ) : null}
            {business.phone ? <a href={`tel:${business.phone}`} className="flex items-center gap-1 underline"><Phone className="size-3.5" />{business.phone}</a> : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6">
        {!business.open ? (
          <p className="mb-6 rounded-xl border border-warning/50 bg-warning/15 px-4 py-3 text-sm">
            {business.name} is not taking orders through this page right now. You can still browse the menu.
          </p>
        ) : !unit ? (
          <p className="mb-6 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">To order, scan the QR code on your table or in your room.</p>
        ) : null}

        {isRoom && business.open ? (
          <section className="mb-8">
            <h2 className="flex items-center gap-2 text-xl font-semibold"><BellRing className="size-5 text-primary" /> Room service</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose what you need and we will bring it to room {unit.label}.</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {data.serviceTypes.map((s) => (
                <button key={s} onClick={() => { setService(s); setServiceNote(""); }} className="rounded-xl border bg-card px-3 py-3 text-left text-sm font-semibold shadow-soft hover:border-primary hover:bg-accent">
                  {s}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {categories.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">The menu is being prepared. Please check back soon.</p>
        ) : (
          <>
            <nav className="sticky top-0 z-10 -mx-4 mb-4 flex gap-2 overflow-x-auto bg-background/95 px-4 py-3 backdrop-blur-sm" aria-label="Menu categories">
              {categories.map((c) => (
                <a key={c.id} href={`#cat-${c.id}`} className="shrink-0 rounded-full border bg-card px-4 py-1.5 text-sm font-semibold hover:bg-accent">{c.name}</a>
              ))}
            </nav>
            {categories.map((c) => (
              <section key={c.id} id={`cat-${c.id}`} className="mb-8 scroll-mt-16">
                <h2 className="text-xl font-semibold">{c.name}</h2>
                <ul className="mt-3 space-y-3">
                  {c.items.map((i) => {
                    const q = cart[i.id] ?? 0;
                    return (
                      <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border bg-card p-3 shadow-soft">
                        <div className="min-w-0">
                          <h3 className="font-semibold">{i.name}</h3>
                          {i.description ? <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">{i.description}</p> : null}
                          <p className="mt-1.5 font-semibold text-primary">{money(i.price, business.currency)}</p>
                          {canOrder ? (
                            <div className="mt-2">
                              {q === 0 ? (
                                <Button size="sm" variant="outline" onClick={() => change(i.id, 1)} aria-label={`Add ${i.name}`}><Plus /> Add</Button>
                              ) : (
                                <div className="inline-flex items-center gap-3 rounded-full border px-1.5 py-1">
                                  <button className="flex size-7 items-center justify-center rounded-full bg-muted" onClick={() => change(i.id, -1)} aria-label={`Remove one ${i.name}`}><Minus className="size-4" /></button>
                                  <span className="min-w-4 text-center text-sm font-bold" aria-label={`${q} in cart`}>{q}</span>
                                  <button className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground" onClick={() => change(i.id, 1)} aria-label={`Add one more ${i.name}`}><Plus className="size-4" /></button>
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                        {i.image_url ? <img src={assetUrl(i.image_url) ?? ""} alt={i.name} loading="lazy" className="size-24 shrink-0 rounded-lg object-cover" /> : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}

        <FeedbackDialog token={token} businessName={business.name} />
      </main>

      {canOrder && count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur-sm">
          <Button size="lg" className="mx-auto flex h-12 w-full max-w-2xl justify-between" onClick={() => setCartOpen(true)}>
            <span className="flex items-center gap-2"><ShoppingBag /> View order ({count})</span>
            <span>{money(total, business.currency)}</span>
          </Button>
        </div>
      ) : null}

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl">
          <div className="mx-auto w-full max-w-2xl">
            <SheetHeader className="px-0 text-left">
              <SheetTitle className="font-display text-xl">Your order</SheetTitle>
              <SheetDescription>{unit ? `${isRoom ? "Room" : "Table"} ${unit.label} · ` : ""}{business.name}</SheetDescription>
            </SheetHeader>
            <ul className="divide-y">
              {lines.map((l) => (
                <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2.5 text-sm">
                  <span className="truncate font-medium">{l.name}</span>
                  <span className="inline-flex items-center gap-2">
                    <button className="flex size-6 items-center justify-center rounded-full bg-muted" onClick={() => change(l.id, -1)} aria-label={`Remove one ${l.name}`}><Minus className="size-3" /></button>
                    <span className="w-4 text-center font-bold">{l.quantity}</span>
                    <button className="flex size-6 items-center justify-center rounded-full bg-muted" onClick={() => change(l.id, 1)} aria-label={`Add one more ${l.name}`}><Plus className="size-3" /></button>
                  </span>
                  <span className="w-24 text-right font-semibold">{money(l.price * l.quantity, business.currency)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t pt-3">
              <span className="font-semibold">Total</span>
              <span className="font-display text-xl font-semibold">{money(total, business.currency)}</span>
            </div>
            <div className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="o-name">Your name (optional)</Label>
                <Input id="o-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="o-note">Note for the kitchen (optional)</Label>
                <Textarea id="o-note" rows={2} maxLength={500} placeholder="Allergies, no onions, extra spicy…" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <Button size="lg" className="h-12 w-full" disabled={orderMutation.isPending || lines.length === 0} onClick={() => orderMutation.mutate()}>
                {orderMutation.isPending ? <Loader2 className="animate-spin" /> : null} Send order
              </Button>
              <p className="pb-2 text-center text-xs text-muted-foreground">You pay {business.name} directly when your order is served.</p>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={service !== null} onOpenChange={(o) => (o ? null : setService(null))}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{service}</DialogTitle>
            <DialogDescription>{unit ? `For room ${unit.label}.` : ""} Add any details that will help the team.</DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Details" rows={3} maxLength={500} placeholder="For example: two extra towels, please." value={serviceNote} onChange={(e) => setServiceNote(e.target.value)} />
          <Button disabled={requestMutation.isPending} onClick={() => (service ? requestMutation.mutate(service) : null)}>
            {requestMutation.isPending ? <Loader2 className="animate-spin" /> : null} Send request
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FeedbackDialog({ token, businessName }: { token: string; businessName: string }) {
  const send = sendFeedback;
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [kind, setKind] = useState<"service" | "food" | "complaint">("service");
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [sent, setSent] = useState(false);
  const mutation = useMutation({
    mutationFn: () => send({ data: { token, kind, rating, comment, name } }),
    onSuccess: (res) => (res.ok ? setSent(true) : void toast.error(res.error)),
    onError: () => toast.error("Your feedback could not be sent. Please try again."),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="mt-4 w-full rounded-xl border border-dashed px-4 py-4 text-center text-sm font-semibold text-primary hover:bg-accent">
          How was your experience? Leave feedback
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        {sent ? (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto size-10 text-success" />
            <DialogHeader>
              <DialogTitle className="mt-3 text-center font-display text-xl">Thank you</DialogTitle>
              <DialogDescription className="text-center">Your feedback was sent to {businessName}.</DialogDescription>
            </DialogHeader>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-xl">Rate your experience</DialogTitle>
              <DialogDescription>Your feedback goes straight to {businessName}.</DialogDescription>
            </DialogHeader>
            <div className="flex justify-center gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => setRating(n)} className="p-1">
                  <Star className={`size-8 ${n <= rating ? "fill-brand text-brand" : "text-border"}`} />
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="What is this about?">
              {(["service", "food", "complaint"] as const).map((k) => (
                <button key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`rounded-lg border px-2 py-2 text-sm font-semibold capitalize ${kind === k ? "border-primary bg-accent" : ""}`}>
                  {k}
                </button>
              ))}
            </div>
            <Textarea aria-label="Comment" rows={3} maxLength={1000} placeholder="Tell us more (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
            <Input aria-label="Your name" maxLength={80} placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            <Button disabled={rating === 0 || mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? <Loader2 className="animate-spin" /> : null} Send feedback
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
