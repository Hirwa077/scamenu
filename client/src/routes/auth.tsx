import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/bits";
import { http } from "@/lib/api";
import { isSignedIn, signIn as startSignIn } from "@/lib/auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Scamenu" },
      { name: "description", content: "Sign in to your Scamenu dashboard with your username or email." },
      { property: "og:title", content: "Sign in — Scamenu" },
      { property: "og:description", content: "Sign in to your Scamenu dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isSignedIn()) void navigate({ to: "/app", replace: true });
  }, [navigate]);

  async function signIn() {
    if (!identifier.trim()) return setError("Enter your username or email address.");
    try {
      await startSignIn(identifier, password);
    } catch (e) {
      return setError(e instanceof Error ? e.message : "That username or password is not correct.");
    }
    await navigate({ to: "/app", replace: true });
  }

  async function forgot() {
    const id = identifier.trim().toLowerCase();
    if (!id.includes("@")) {
      return setError("Password reset by email works for accounts that sign in with an email address. If you sign in with a username, ask your manager to set a new password for you.");
    }
    try {
      await http.post("/auth/forgot", { email: id });
    } catch {
      return setError("The reset email could not be sent. Please try again in a few minutes.");
    }
    setNotice("If an account exists for that email, a link to set a new password is on its way.");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Link to="/" aria-label="Scamenu home">
            <Logo className="text-2xl" />
          </Link>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-soft sm:p-8">
          <h1 className="text-2xl font-semibold">{mode === "signin" ? "Sign in" : "Reset your password"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signin" ? "Use the username or email address of your account." : "Enter the email address you registered with."}
          </p>
          <form
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              setNotice(null);
              setBusy(true);
              try {
                await (mode === "signin" ? signIn() : forgot());
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="identifier">{mode === "signin" ? "Username or email" : "Email"}</Label>
              <Input id="identifier" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            </div>
            {mode === "signin" ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => { setMode("forgot"); setError(null); }}>
                    Forgot password?
                  </button>
                </div>
                <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            ) : null}
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            {notice ? <p role="status" className="text-sm text-success">{notice}</p> : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              {mode === "signin" ? "Sign in" : "Send reset link"}
            </Button>
            {mode === "forgot" ? (
              <button type="button" className="w-full text-center text-sm font-medium text-primary hover:underline" onClick={() => { setMode("signin"); setError(null); setNotice(null); }}>
                Back to sign in
              </button>
            ) : null}
          </form>
        </div>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          New to Scamenu?{" "}
          <Link to="/register" className="font-semibold text-primary hover:underline">
            Register your business
          </Link>
        </p>
      </div>
    </div>
  );
}
