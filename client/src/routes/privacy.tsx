import { createFileRoute } from "@tanstack/react-router";

import { PageHero, SiteLayout } from "@/components/site/site-layout";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — Scamenu" },
      { name: "description", content: "What information Scamenu collects, why, and who can see it." },
      { property: "og:title", content: "Privacy policy — Scamenu" },
      { property: "og:description", content: "What information Scamenu collects, why, and who can see it." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <SiteLayout>
      <PageHero eyebrow="Legal" title="Privacy policy" text="What information Scamenu collects, why, and who can see it." />
      <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-14 sm:px-6">
          <section>
            <h2 className="text-xl font-semibold">1. What we collect</h2>
            <p className="mt-2 text-muted-foreground">From businesses: business details, owner and employee names, sign-in names, email addresses and phone numbers. From customers and guests: the items they order, the services they request, the table or room, and any name, note or feedback they choose to give.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">2. Why we use it</h2>
            <p className="mt-2 text-muted-foreground">To run the service: to show menus, pass orders and requests to the right business, give each business its reports, manage subscriptions and answer support requests.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">3. Who can see it</h2>
            <p className="mt-2 text-muted-foreground">A business can only see its own information. Platform administrators can see business accounts in order to approve, support and bill them. We do not sell personal information.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">4. Payments</h2>
            <p className="mt-2 text-muted-foreground">Scamenu records how a payment was made and its amount. It does not store card numbers or Mobile Money PINs.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">5. How long we keep it</h2>
            <p className="mt-2 text-muted-foreground">Business records are kept while the account exists. When an account is deactivated you can ask us to delete its information.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">6. Your choices</h2>
            <p className="mt-2 text-muted-foreground">You can correct your business details and your own profile at any time, and you can contact us to ask what information we hold about you or to have it removed.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">7. Security</h2>
            <p className="mt-2 text-muted-foreground">Accounts are protected by passwords, every business's information is kept separate, and important administrative actions are logged.</p>
          </section>
      </article>
    </SiteLayout>
  );
}
