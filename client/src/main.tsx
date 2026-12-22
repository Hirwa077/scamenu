import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { queryClient, router } from "./router";
import "./styles.css";

// When the server says the session is over (expired token, changed password), go back to sign in.
window.addEventListener("scamenu:signed-out", () => {
  queryClient.clear();
  void router.navigate({ to: "/auth", replace: true });
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
