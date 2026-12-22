import { createFileRoute } from "@tanstack/react-router";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PageHero, SiteLayout } from "@/components/site/site-layout";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "Frequently asked questions — Scamenu" },
      { name: "description", content: "Answers about registering a business, QR codes, staff accounts and subscriptions on Scamenu." },
      { property: "og:title", content: "Frequently asked questions — Scamenu" },
      { property: "og:description", content: "Answers about registering, QR codes, staff accounts and subscriptions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Faq,
});

const QA = [
  { q: "Who can register on Scamenu?", a: "Hotels, restaurants, cafes, bars, resorts, lodges, guest houses and other hospitality businesses." },
  { q: "Do my customers need to install an app?", a: "No. They scan the QR code on their table or in their room with their phone camera and the menu or room service page opens in the browser." },
  { q: "What happens after I register?", a: "You confirm your email address and your business waits for approval. While you wait you can already sign in and set up branches, tables, rooms and your menu. Customers can order once the account is approved." },
  { q: "Can I manage several locations?", a: "Yes. A plan allows a number of branches. Each branch has its own tables or rooms, QR codes and staff, and the owner sees all of them." },
  { q: "How do my employees sign in?", a: "You create a username and password for each employee from the Team page and choose their role. They sign in on the same sign-in page as you." },
  { q: "Can another business see my information?", a: "No. Each business can only see its own rooms, tables, employees, guests, orders and financial records." },
  { q: "What if a QR code is damaged or copied?", a: "You can switch a code off or replace it with a new one at any time. The old code stops working immediately." },
  { q: "How do I pay for my subscription?", a: "The Scamenu team records your payment against your account and your subscription is extended. Your payment history and expiry date are shown on your Subscription page." },
];

function Faq() {
  return (
    <SiteLayout>
      <PageHero eyebrow="FAQ" title="Frequently asked questions" text="The short answers to what businesses ask us most." />
      <section className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
        <Accordion type="single" collapsible className="rounded-2xl border bg-card px-5 shadow-soft">
          {QA.map((x) => (
            <AccordionItem key={x.q} value={x.q}>
              <AccordionTrigger className="text-left text-base font-semibold">{x.q}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">{x.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </SiteLayout>
  );
}
