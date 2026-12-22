import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { notificationTarget, timeAgo, type Portal } from "@/lib/domain";
import { notificationsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function NotificationBell({ userId, portal, className }: { userId: string; portal: Portal; className?: string }) {
  const [open, setOpen] = useState(false);
  const { data } = useQuery(notificationsQuery(userId));
  const act = useAction([["notifications", userId]]);
  const unread = data?.unread ?? 0;
  const items = data?.items ?? [];

  // New notifications arrive by polling every few seconds. Anything newer than what we already showed pops up as a toast.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    if (seen.current) {
      for (const n of data.items) if (!seen.current.has(n.id) && !n.read_at) toast(n.title);
    }
    seen.current = new Set(data.items.map((n) => n.id));
  }, [data]);

  const markRead = (id?: string) => act(() => api.post("/notifications/read", id ? { id } : {}));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
          className={cn("relative", className)}
        >
          <Bell />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4.5 text-destructive-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold">Notifications</p>
          {unread > 0 ? (
            <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => void markRead()}>
              Mark all as read
            </button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing new yet. Orders, requests and updates will show up here.</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  to={notificationTarget(n.kind, portal)}
                  onClick={() => {
                    setOpen(false);
                    if (!n.read_at) void markRead(n.id);
                  }}
                  className={cn("flex gap-3 px-4 py-3 text-left hover:bg-accent/60", !n.read_at && "bg-secondary/70")}
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{n.title}</span>
                    {n.body ? <span className="line-clamp-2 block text-sm text-muted-foreground">{n.body}</span> : null}
                    <span className="mt-0.5 block text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
