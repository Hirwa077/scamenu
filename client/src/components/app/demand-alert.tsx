import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Volume2, VolumeX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { audioReady, startRinging, stopRinging, unlockAudio } from "@/lib/alert-sound";
import { timeAgo } from "@/lib/domain";
import { notificationsQuery } from "@/lib/queries";

const KEY = "scamenu.alerts";
const DEMAND_KINDS = ["order", "request"];

function readEnabled() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

/**
 * Full-screen alarm for customer demands (new orders and service requests).
 * It rings, vibrates and flashes the tab title until staff acknowledge it.
 */
export function DemandAlert({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery(notificationsQuery(userId));
  const [enabled, setEnabled] = useState(readEnabled);
  const [, force] = useState(0);

  const demands = (data?.items ?? []).filter((n) => !n.read_at && DEMAND_KINDS.includes(n.kind));
  const count = demands.length;
  const newest = demands[0]?.id;

  // Sound needs one tap or key press first; listen for it once.
  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      force((n) => n + 1);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (enabled && count > 0) startRinging();
    else stopRinging();
    return stopRinging;
  }, [enabled, count > 0]);

  // A system notification helps when the tab is in the background.
  useEffect(() => {
    if (!newest || !enabled || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const n = demands[0];
    if (!n || !document.hidden) return;
    try {
      new Notification(n.title, { body: n.body ?? "", tag: "scamenu-demand", requireInteraction: true });
    } catch {
      /* some browsers only allow this from a service worker */
    }
  }, [newest]);

  // Flash the tab title.
  useEffect(() => {
    if (count === 0) return;
    const original = document.title.replace(/^🔔 \(\d+\) /, "");
    let on = false;
    const id = setInterval(() => {
      on = !on;
      document.title = on ? `🔔 (${count}) ${original}` : original;
    }, 900);
    return () => {
      clearInterval(id);
      document.title = original;
    };
  }, [count]);

  async function acknowledge() {
    stopRinging();
    await Promise.all(demands.map((n) => api.post("/notifications/read", { id: n.id })));
    await qc.invalidateQueries({ queryKey: ["notifications", userId] });
  }

  function toggle() {
    const next = !enabled;
    setEnabled(next);
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (next) {
      unlockAudio();
      if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    }
  }

  const target = demands[0]?.kind === "request" ? "/app/requests" : "/app/orders";

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        className="no-print fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full border bg-card px-3 py-2 text-xs font-semibold shadow-soft hover:bg-accent lg:left-72"
        aria-pressed={enabled}
      >
        {enabled ? <Volume2 className="size-4 text-primary" /> : <VolumeX className="size-4 text-muted-foreground" />}
        Sound alerts {enabled ? "on" : "off"}
      </button>

      {count > 0 ? (
        <div role="alertdialog" aria-modal="true" aria-label="New customer demand" className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-destructive/95 p-4 text-destructive-foreground">
          <div className="w-full max-w-lg text-center">
            <BellRing className="mx-auto size-24 animate-bounce" />
            <h2 className="mt-4 text-4xl font-bold">{count === 1 ? "New customer demand!" : `${count} customer demands!`}</h2>
            <ul className="mt-6 space-y-2 text-left">
              {demands.slice(0, 5).map((n) => (
                <li key={n.id} className="rounded-xl bg-background/15 px-4 py-3">
                  <p className="text-lg font-semibold">{n.title}</p>
                  {n.body ? <p className="text-sm opacity-90">{n.body}</p> : null}
                  <p className="text-xs opacity-75">{timeAgo(n.created_at)}</p>
                </li>
              ))}
              {count > 5 ? <li className="text-center text-sm opacity-90">and {count - 5} more</li> : null}
            </ul>
            {enabled && !audioReady() ? <p className="mt-4 text-sm font-semibold">Tap anywhere to turn the sound on.</p> : null}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button asChild size="lg" variant="secondary" className="h-14 px-8 text-lg">
                <Link to={target} onClick={() => void acknowledge()}>Open and stop alarm</Link>
              </Button>
              <Button size="lg" variant="outline" className="h-14 border-white/60 bg-transparent px-8 text-lg text-white hover:bg-white/15 hover:text-white" onClick={() => void acknowledge()}>
                Stop alarm
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
