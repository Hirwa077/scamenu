import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isSignedIn } from "@/lib/auth";
import { Logo } from "@/components/app/bits";

const LINKS = [
  { to: "/features", label: "Features" },
  { to: "/pricing", label: "Pricing" },
  { to: "/about", label: "About" },
  { to: "/faq", label: "FAQ" },
  { to: "/contact", label: "Contact" },
] as const;

function AccountButtons({ stacked = false }: { stacked?: boolean }) {
  const signedIn = isSignedIn();
  const cls = stacked ? "w-full" : "";
  if (signedIn) {
    return (
      <Button asChild className={cls}>
        <Link to="/app">Open dashboard</Link>
      </Button>
    );
  }
  return (
    <>
      <Button asChild variant="ghost" className={cls}>
        <Link to="/auth">Sign in</Link>
      </Button>
      <Button asChild className={cls}>
        <Link to="/register">Register your business</Link>
      </Button>
    </>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="Scamenu home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <AccountButtons />
          </div>
          <Button variant="outline" size="icon" className="md:hidden" aria-label="Toggle menu" onClick={() => setOpen((o) => !o)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
        {open ? (
          <div className="border-t px-4 py-4 md:hidden">
            <nav className="flex flex-col">
              {LINKS.map((l) => (
                <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="rounded-md px-2 py-2.5 text-sm font-medium">
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2">
              <AccountButtons stacked />
            </div>
          </div>
        ) : null}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t bg-sidebar text-sidebar-foreground">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo light className="text-sidebar-foreground" />
            <p className="mt-3 max-w-sm text-sm text-sidebar-foreground/70">
              One platform. Multiple businesses. Independent management. Connected hospitality services.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold">Platform</p>
            <ul className="mt-3 space-y-2 text-sm text-sidebar-foreground/70">
              <li><Link to="/features" className="hover:text-sidebar-foreground">Features</Link></li>
              <li><Link to="/pricing" className="hover:text-sidebar-foreground">Pricing</Link></li>
              <li><Link to="/register" className="hover:text-sidebar-foreground">Register your business</Link></li>
              <li><Link to="/auth" className="hover:text-sidebar-foreground">Sign in</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold">Company</p>
            <ul className="mt-3 space-y-2 text-sm text-sidebar-foreground/70">
              <li><Link to="/about" className="hover:text-sidebar-foreground">About</Link></li>
              <li><Link to="/contact" className="hover:text-sidebar-foreground">Contact and support</Link></li>
              <li><Link to="/terms" className="hover:text-sidebar-foreground">Terms and conditions</Link></li>
              <li><Link to="/privacy" className="hover:text-sidebar-foreground">Privacy policy</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-sidebar-border py-4 text-center text-xs text-sidebar-foreground/60">
          © {new Date().getFullYear()} Scamenu. All rights reserved.
        </div>
      </footer>
    </div>
  );
}

export function PageHero({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <section className="border-b bg-secondary/60">
      <div className="mx-auto w-full max-w-4xl px-4 py-14 text-center sm:px-6 sm:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        <h1 className="mt-3 text-4xl font-semibold text-foreground sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">{text}</p>
      </div>
    </section>
  );
}
