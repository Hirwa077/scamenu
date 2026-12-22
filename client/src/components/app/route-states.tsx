import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { PageError, PageLoading } from "./bits";

function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <PageError
      message={error instanceof Error ? error.message : "Something went wrong."}
      onRetry={() => {
        void router.invalidate();
        reset();
      }}
    />
  );
}

function RouteNotFound() {
  return <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">We couldn't find that.</div>;
}

/** Loading, error and not-found states shared by every dashboard page. */
export const routeStates = {
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  pendingComponent: PageLoading,
};
