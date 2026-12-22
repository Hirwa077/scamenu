import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/bits";
import { http } from "@/lib/api";
import { startSession } from "@/lib/auth";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Scamenu" },
      { name: "description", content: "Choose a new password for your Scamenu account." },
      { property: "og:title", content: "Set a new password — Scamenu" },
      { property: "og:description", content: "Choose a new password for your Scamenu account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const state: "ready" | "invalid" = token.length >= 20 ? "ready" : "invalid";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Link to="/"><Logo className="text-2xl" /></Link>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-soft sm:p-8">
          <h1 className="text-2xl font-semibold">Set a new password</h1>
          {state === "invalid" ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">This reset link is no longer valid. Request a new one from the sign-in page.</p>
              <Button asChild className="mt-5 w-full"><Link to="/auth">Go to sign in</Link></Button>
            </>
          ) : (
            <form
              className="mt-5 space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError(null);
                try {
                  const res = await http.post<{ token: string }>("/auth/reset", { token, password });
                  startSession(res.token);
                } catch (err) {
                  setBusy(false);
                  return setError(err instanceof Error ? err.message : "Please try again.");
                }
                setBusy(false);
                await navigate({ to: "/app", replace: true });
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : null} Save password
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
