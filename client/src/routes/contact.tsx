import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHero, SiteLayout } from "@/components/site/site-layout";
import { sendContact } from "@/lib/public";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact and support — Scamenu" },
      { name: "description", content: "Send the Scamenu team a question about registering your business, your account or your subscription." },
      { property: "og:title", content: "Contact and support — Scamenu" },
      { property: "og:description", content: "Send the Scamenu team a question." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Contact,
});

function Contact() {
  const send = sendContact;
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "", trap: "" });
  const mutation = useMutation({ mutationFn: send });
  const failed = mutation.isError || mutation.data?.ok === false;

  return (
    <SiteLayout>
      <PageHero eyebrow="Contact and support" title="Talk to us" text="Questions about registering, your account or your subscription? Send us a message." />
      <section className="mx-auto w-full max-w-xl px-4 py-14 sm:px-6">
        {mutation.data?.ok ? (
          <div className="rounded-2xl border bg-card p-8 text-center shadow-soft">
            <CheckCircle2 className="mx-auto size-10 text-success" />
            <h2 className="mt-4 text-2xl font-semibold">Message received</h2>
            <p className="mt-2 text-sm text-muted-foreground">Thank you, {form.name}. Your message has been saved for the Scamenu team.</p>
          </div>
        ) : (
          <form
            className="space-y-4 rounded-2xl border bg-card p-6 shadow-soft"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate({ data: form });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="c-name">Your name</Label>
                <Input id="c-name" required minLength={2} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-email">Email</Label>
                <Input id="c-email" type="email" required maxLength={200} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-subject">Subject</Label>
              <Input id="c-subject" maxLength={150} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-message">Message</Label>
              <Textarea id="c-message" required minLength={5} maxLength={3000} rows={6} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
            </div>
            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.trap} onChange={(e) => setForm({ ...form, trap: e.target.value })} />
            {failed ? <p className="text-sm text-destructive">Your message could not be sent. Please check the form and try again.</p> : null}
            <Button type="submit" className="w-full" disabled={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="animate-spin" /> : null} Send message
            </Button>
          </form>
        )}
      </section>
    </SiteLayout>
  );
}
