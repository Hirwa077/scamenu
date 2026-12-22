import { createFileRoute } from "@tanstack/react-router";

import { PageHero, SiteLayout } from "@/components/site/site-layout";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — Scamenu" },
      { name: "description", content: "Scamenu is a digital hospitality platform that helps hotels and restaurants manage their business and serve guests by QR code." },
      { property: "og:title", content: "About — Scamenu" },
      { property: "og:description", content: "Why we built Scamenu and what we want it to do for hospitality businesses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: About,
});

const MISSION = [
  "Simplify hotel and restaurant management.",
  "Digitise traditional hospitality services.",
  "Improve the customer experience.",
  "Reduce manual work.",
  "Give owners one place to manage and monitor their business.",
  "Make digital management accessible to businesses of every size.",
];

function About() {
  return (
    <SiteLayout>
      <PageHero
        eyebrow="About Scamenu"
        title="Hospitality, connected"
        text="One platform where hotels, restaurants, cafes and bars register, manage their operations and serve their guests digitally."
      />
      <section className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold">Our vision</h2>
          <p className="mt-3 text-muted-foreground">
            A comprehensive digital hospitality platform that lets hotels and restaurants run their business efficiently while giving
            customers convenient digital services.
          </p>
          <h2 className="mt-8 text-2xl font-semibold">How it works</h2>
          <p className="mt-3 text-muted-foreground">
            Many independent businesses share one platform. Each one gets its own private space with its own branches, employees,
            menu, rooms, orders and reports. No business can see another's information.
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-soft">
          <h2 className="text-2xl font-semibold">Our mission</h2>
          <ul className="mt-4 space-y-3">
            {MISSION.map((m, i) => (
              <li key={m} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm">
                <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">{i + 1}</span>
                <span className="pt-0.5 text-muted-foreground">{m}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </SiteLayout>
  );
}
