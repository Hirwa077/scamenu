import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHero, SiteLayout } from "@/components/site/site-layout";
import { money } from "@/lib/domain";
import { plansQuery } from "@/lib/queries";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing and plans — Scamenu" },
      { name: "description", content: "Scamenu subscription plans for restaurants, cafes, bars and hotels of every size." },
      { property: "og:title", content: "Pricing and plans — Scamenu" },
      { property: "og:description", content: "Subscription plans for hospitality businesses of every size." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(plansQuery),
  errorComponent: PricingError,
  notFoundComponent: () => <SiteLayout><p className="p-16 text-center">Plans not found.</p></SiteLayout>,
  component: Pricing,
});

function PricingError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <SiteLayout>
      <div className="p-16 text-center">
        <p className="text-muted-foreground">The plans could not be loaded.</p>
        <Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
      </div>
    </SiteLayout>
  );
}

function Pricing() {
  const { data: plans } = useSuspenseQuery(plansQuery);
  const active = plans.filter((p) => p.is_active);
  return (
    <SiteLayout>
      <PageHero eyebrow="Pricing" title="A plan for every kind of house" text="Pick a plan when you register. You can move up or down later." />
      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        {active.length === 0 ? (
          <p className="text-center text-muted-foreground">Plans will be announced soon.</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {active.map((p, i) => (
              <div key={p.id} className={`flex flex-col rounded-2xl border bg-card p-6 shadow-soft ${i === 1 ? "border-primary ring-3 ring-primary/15" : ""}`}>
                <h2 className="text-2xl font-semibold">{p.name}</h2>
                <p className="mt-2 min-h-10 text-sm text-muted-foreground">{p.description}</p>
                <p className="mt-5 font-display text-3xl font-semibold">
                  {money(p.price_monthly, p.currency)}
                  <span className="font-sans text-sm font-medium text-muted-foreground"> / month</span>
                </p>
                <ul className="mt-5 flex-1 space-y-2.5">
                  {p.features.map((f) => (
                    <li key={f} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-sm">
                      <Check className="mt-0.5 size-4 text-success" />
                      <span>{f}</span>
                    </li>
                  ))}
                  <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-sm">
                    <Check className="mt-0.5 size-4 text-success" />
                    <span>{p.max_branches === 1 ? "1 branch" : `Up to ${p.max_branches} branches`}</span>
                  </li>
                </ul>
                <Button asChild className="mt-6" variant={i === 1 ? "default" : "outline"}>
                  <Link to="/register">Choose {p.name}</Link>
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
