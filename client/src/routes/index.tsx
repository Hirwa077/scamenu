import { createFileRoute, Link } from "@tanstack/react-router";
import { BedDouble, ChefHat, ClipboardList, QrCode, ShieldCheck, Users, UtensilsCrossed, BarChart3, ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SiteLayout } from "@/components/site/site-layout";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Scamenu — QR menus, room service and hospitality management" },
      { name: "description", content: "Register your hotel, restaurant, cafe or bar on Scamenu. Guests scan a QR code to order or request room service; your team handles it all from one dashboard." },
      { property: "og:title", content: "Scamenu — QR menus, room service and hospitality management" },
      { property: "og:description", content: "Guests scan, order and request service. Your team runs it all from one dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const STEPS = [
  { n: "1", title: "Register your business", text: "Tell us about your hotel, restaurant, cafe or bar and create the owner account." },
  { n: "2", title: "Set up tables, rooms and menu", text: "Add branches, tables or rooms and your food and drinks. Every table and room gets its own QR code." },
  { n: "3", title: "Guests scan and order", text: "No app to install. Orders and room service requests reach your team the moment they are sent." },
];

const FEATURES = [
  { icon: QrCode, title: "QR codes for every table and room", text: "Download, print, switch off or replace a code at any time." },
  { icon: UtensilsCrossed, title: "Digital menu", text: "Categories, photos, prices and availability you can change in seconds." },
  { icon: ChefHat, title: "Orders and kitchen", text: "Follow each order from pending to served with one tap per step." },
  { icon: BedDouble, title: "Hotel room service", text: "Towels, cleaning, laundry, meals and more, requested from the room." },
  { icon: Users, title: "Your whole team", text: "Give waiters, kitchen, reception and housekeeping their own sign-in." },
  { icon: ClipboardList, title: "Reservations", text: "Keep table and room bookings in one list with their status." },
  { icon: BarChart3, title: "Reports", text: "Sales, popular items, payment methods and ratings for any dates." },
  { icon: ShieldCheck, title: "Private by design", text: "Each business only ever sees its own rooms, staff, guests and money." },
];

function Home() {
  return (
    <SiteLayout>
      <section className="relative overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-accent-foreground">
              For hotels, restaurants, cafes and bars
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] text-foreground sm:text-5xl lg:text-6xl">
              Scan. Order. <span className="text-primary">Served.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Scamenu gives every table and every room a QR code. Guests browse your menu, order food and request services from their
              phone, while your team manages orders, rooms, staff and reports in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/register">
                  Register your business <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/pricing">See plans</Link>
              </Button>
            </div>
          </div>
          <div className="relative">
            <div className="absolute -inset-3 -z-10 rotate-2 rounded-[2rem] bg-brand/40" />
            <img
              src="/images/scamenu-hero.jpg"
              onError={(e) => {
                // Drop your own photo at public/images/scamenu-hero.jpg; until then show the placeholder.
                if (!e.currentTarget.src.endsWith(".svg")) e.currentTarget.src = "/images/scamenu-hero-placeholder.svg";
              }}
              alt="A guest scanning a QR code on a restaurant table with their phone"
              width={1472}
              height={1104}
              fetchPriority="high"
              className="aspect-[4/3] w-full rounded-[1.75rem] object-cover shadow-soft"
            />
          </div>
        </div>
      </section>

      <section className="border-y bg-secondary/60">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-3xl font-semibold sm:text-4xl">Up and running in three steps</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border bg-card p-6 shadow-soft">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary font-display text-lg font-semibold text-primary-foreground">
                  {s.n}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="max-w-xl text-3xl font-semibold sm:text-4xl">Everything a hospitality business needs to serve digitally</h2>
          <Link to="/features" className="text-sm font-semibold text-primary hover:underline">
            All features →
          </Link>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border bg-card p-5">
              <f.icon className="size-6 text-primary" />
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
        <div className="rounded-[2rem] bg-primary px-6 py-12 text-center text-primary-foreground sm:px-12">
          <h2 className="text-3xl font-semibold sm:text-4xl">Ready to put your menu on every table?</h2>
          <p className="mx-auto mt-3 max-w-xl text-primary-foreground/80">
            Register today. Once your account is approved you can start setting up your branches, menu and QR codes.
          </p>
          <Button asChild size="lg" className="mt-7 bg-brand text-brand-foreground hover:bg-brand/90">
            <Link to="/register">Register your business</Link>
          </Button>
        </div>
      </section>
    </SiteLayout>
  );
}
