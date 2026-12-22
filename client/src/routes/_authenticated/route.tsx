import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { ApiError } from "@/lib/api";
import { isSignedIn, meQuery } from "@/lib/auth";

// Every signed-in page starts here: one call to the API says who you are, which business you belong to and any platform role.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    if (!isSignedIn()) throw redirect({ to: "/auth" });
    try {
      const me = await context.queryClient.fetchQuery(meQuery);
      return { me, user: { id: me.user.id, email: me.user.email } };
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) throw redirect({ to: "/auth" });
      throw e;
    }
  },
  component: () => <Outlet />,
});
