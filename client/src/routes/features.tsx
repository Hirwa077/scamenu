import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHero, SiteLayout } from "@/components/site/site-layout";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Features — Scamenu" },
      { name: "description", content: "QR menus, ordering, kitchen board, hotel room service, reservations, staff accounts, branches and reports — what Scamenu does for hotels and restaurants." },
      { property: "og:title", content: "Features — Scamenu" },
      { property: "og:description", content: "What Scamenu does for hotels, restaurants, cafes and bars." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Features,
});

const GROUPS = [
  {
    title: "For restaurants, cafes and bars",
    points: [
      "A QR code for every table that opens your menu and knows the table",
      "Menu categories, photos, prices and one-tap availability",
      "Customers add to a cart, send the order and follow its progress",
      "An order board for waiters and kitchen: pending, confirmed, preparing, ready, served",
      "Table reservations with date, time and party size",
      "Record how each order was paid: cash, Mobile Money, bank or online",
    ],
  },
  {
    title: "For hotels, resorts, lodges and guest houses",
    points: [
      "A QR code in every room that opens that room's service page",
      "Guests request meals, towels, bedsheets, toiletries, cleaning, laundry, maintenance or reception help",
      "Staff accept, work on and complete each request, and the guest sees the update",
      "Room list with categories, prices and status: available, occupied, reserved, cleaning, maintenance",
      "Room bookings with check-in and check-out",
      "Food ordering to the room from the same menu",
    ],
  },
  {
    title: "For owners and managers",
    points: [
      "Several branches under one account, each with its own tables, rooms and team",
      "Sign-ins for every employee with a role that fits their job",
      "Dashboard with today's orders, revenue, occupancy and pending requests",
      "Reports for any dates: sales by day, popular items, tables, payment methods",
      "Customer ratings and complaints with your replies",
      "Subscription, payment history and support tickets in one place",
    ],
  },
  {
    title: "For the platform owner",
    points: [
      "Approve, suspend, reactivate or deactivate any registered business",
      "Create and price subscription plans",
      "Record subscription payments and extend subscriptions",
      "See every business, user, payment and support ticket",
      "Platform-wide numbers: businesses, revenue and growth",
      "A log of important actions across the platform",
    ],
  },
];

function Features() {
  return (
    <SiteLayout>
      <PageHero eyebrow="Features" title="One platform for the whole house" text="From the first scan at the table to the end-of-month report." />
      <section className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-14 sm:px-6 md:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.title} className="rounded-2xl border bg-card p-6 shadow-soft">
            <h2 className="text-2xl font-semibold">{g.title}</h2>
            <ul className="mt-5 space-y-3">
              {g.points.map((p) => (
                <li key={p} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm text-muted-foreground">
                  <Check className="mt-0.5 size-4 text-success" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <div className="pb-16 text-center">
        <Button asChild size="lg">
          <Link to="/register">Register your business</Link>
        </Button>
      </div>
    </SiteLayout>
  );
}
