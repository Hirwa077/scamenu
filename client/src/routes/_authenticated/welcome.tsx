import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Logo } from "@/components/app/bits";
import { signOut } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/welcome")({
  head: () => ({ meta: [{ title: "No business linked — Scamenu" }, { name: "robots", content: "noindex" }] }),
  component: Welcome,
});

function Welcome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-soft">
        <Logo className="text-2xl" />
        <h1 className="mt-5 text-2xl font-semibold">No business is linked to this account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account is not part of a business, or it has been switched off by your manager. Ask your manager, or contact the Scamenu team.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button asChild><Link to="/contact">Contact support</Link></Button>
          <Button
            variant="outline"
            onClick={async () => {
              await signOut(queryClient);
              await navigate({ to: "/auth", replace: true });
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
