import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { LogOut, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { signOut as signOutSession } from "@/lib/auth";
import type { Portal } from "@/lib/domain";
import { Logo } from "./bits";
import { DemandAlert } from "./demand-alert";
import { NotificationBell } from "./notification-bell";

export type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };

function Nav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {items.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.exact ?? false }}
          {...(onNavigate ? { onClick: onNavigate } : {})}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-primary data-[status=active]:text-sidebar-primary-foreground"
        >
          <item.icon className="size-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function PortalShell({ items, title, subtitle, userName, userId, portal, banner, children }: {
  items: NavItem[]; title: string; subtitle: string; userName: string; userId: string; portal: Portal; banner?: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await signOutSession(queryClient);
    await navigate({ to: "/auth", replace: true });
  }

  const side = (close?: () => void) => (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 pb-4 pt-5">
        <Logo light className="text-sidebar-foreground" />
        <div className="mt-4 rounded-lg bg-sidebar-accent px-3 py-2">
          <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">{title}</p>
          <p className="truncate text-xs text-sidebar-foreground/70">{subtitle}</p>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <Nav items={items} {...(close ? { onNavigate: close } : {})} />
      </div>
      <div className="border-t border-sidebar-border p-3">
        <p className="truncate px-2 pb-2 text-xs text-sidebar-foreground/70">Signed in as {userName}</p>
        <button
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="size-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="no-print fixed inset-y-0 left-0 hidden w-64 lg:block">{side()}</aside>
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <Logo />
        <div className="flex items-center gap-2">
        <NotificationBell userId={userId} portal={portal} />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 border-0 p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            {side(() => setOpen(false))}
          </SheetContent>
        </Sheet>
        </div>
      </header>
      {portal === "app" ? <DemandAlert userId={userId} /> : null}
      <div className="lg:pl-64">
        <div className="no-print hidden justify-end border-b px-8 py-2 lg:flex">
          <NotificationBell userId={userId} portal={portal} />
        </div>
        {banner}
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
