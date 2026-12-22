import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { label } from "@/lib/domain";

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-xl font-semibold", className)}>
      <svg viewBox="0 0 64 64" className="size-7 shrink-0" aria-hidden="true">
        <rect width="64" height="64" rx="16" className={light ? "fill-sidebar-accent" : "fill-primary"} />
        <g className="fill-brand">
          <rect x="14" y="14" width="14" height="14" rx="4" />
          <rect x="36" y="14" width="14" height="14" rx="4" />
          <rect x="14" y="36" width="14" height="14" rx="4" />
        </g>
        <g className="fill-primary-foreground">
          <rect x="36" y="36" width="6" height="6" rx="2" />
          <rect x="44" y="44" width="6" height="6" rx="2" />
        </g>
      </svg>
      Scamenu
    </span>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function StatCard({ label: text, value, hint, icon: Icon }: { label: string; value: ReactNode; hint?: string | undefined; icon?: LucideIcon }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-soft">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">{text}</p>
        {Icon ? <Icon className="size-4 shrink-0 text-primary" /> : null}
      </div>
      <p className="mt-2 font-display text-2xl font-semibold text-foreground">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const TONES: Record<string, string> = {
  good: "bg-success/15 text-success",
  warn: "bg-warning/20 text-brand-foreground",
  bad: "bg-destructive/12 text-destructive",
  info: "bg-info/12 text-info",
  idle: "bg-muted text-muted-foreground",
};

const STATUS_TONE: Record<string, keyof typeof TONES> = {
  active: "good", completed: "good", available: "good", paid: "good", resolved: "good", confirmed: "info", checked_in: "good",
  pending: "warn", open: "warn", reserved: "warn", unpaid: "warn", expiring: "warn", cleaning: "warn",
  preparing: "info", accepted: "info", in_progress: "info", ready: "good", out_for_delivery: "info", occupied: "info",
  suspended: "bad", cancelled: "bad", expired: "bad", maintenance: "bad", out_of_service: "bad", deactivated: "idle",
  closed: "idle", refunded: "idle", inactive: "idle", none: "idle",
};

export function StatusBadge({ status, text }: { status: string; text?: string }) {
  const tone = STATUS_TONE[status] ?? "idle";
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[tone])}>
      {text ?? label(status)}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string | undefined; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed bg-card/60 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
      {text ? <p className="mt-1 max-w-md text-sm text-muted-foreground">{text}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card shadow-soft", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="font-sans text-sm font-semibold tracking-normal text-foreground">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function PageLoading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <div className="h-8 w-56 animate-pulse rounded-md bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

export function PageError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-xl border bg-card p-8 text-center">
      <h2 className="text-lg font-semibold">This page didn't load</h2>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      <button onClick={onRetry} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
        Try again
      </button>
    </div>
  );
}
