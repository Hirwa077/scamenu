import { createFileRoute } from "@tanstack/react-router";

import { PageHero, SiteLayout } from "@/components/site/site-layout";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms and conditions — Scamenu" },
      { name: "description", content: "The terms that apply to businesses and people using Scamenu." },
      { property: "og:title", content: "Terms and conditions — Scamenu" },
      { property: "og:description", content: "The terms that apply to businesses and people using Scamenu." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Terms,
});

function Terms() {
  return (
    <SiteLayout>
      <PageHero eyebrow="Legal" title="Terms and conditions" text="The terms that apply to businesses and people using Scamenu." />
      <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-14 sm:px-6">
          <section>
            <h2 className="text-xl font-semibold">1. Using Scamenu</h2>
            <p className="mt-2 text-muted-foreground">Scamenu is a platform for hospitality businesses. By registering a business or using an account created for you, you agree to these terms. You must give accurate information about your business and keep your sign-in details private.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">2. Business accounts</h2>
            <p className="mt-2 text-muted-foreground">Each registered business has its own account, which is reviewed before it becomes active. The business owner is responsible for the employees they add, the menu, prices and services they publish, and the orders and requests they accept.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">3. Subscriptions</h2>
            <p className="mt-2 text-muted-foreground">Access to the platform is provided under a subscription plan with a start date and an expiry date. When a subscription expires, customers can no longer place orders until it is renewed. Plans and prices may change; changes apply from your next renewal.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">4. Acceptable use</h2>
            <p className="mt-2 text-muted-foreground">You may not use Scamenu to break the law, to access another business's information, to disrupt the platform, or to publish misleading or harmful content.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">5. Suspension and closure</h2>
            <p className="mt-2 text-muted-foreground">We may suspend or deactivate an account that breaks these terms or is not paid for. You may ask us to deactivate your account at any time.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">6. Customers and guests</h2>
            <p className="mt-2 text-muted-foreground">Orders and service requests are agreements between the customer and the business. Scamenu passes them on and does not prepare, deliver or charge for them.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">7. Liability</h2>
            <p className="mt-2 text-muted-foreground">The platform is provided as it is. To the extent the law allows, Scamenu is not liable for lost revenue, lost data or indirect losses arising from its use.</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">8. Changes</h2>
            <p className="mt-2 text-muted-foreground">We may update these terms. If the changes are significant we will tell registered businesses before they take effect.</p>
          </section>
      </article>
    </SiteLayout>
  );
}
