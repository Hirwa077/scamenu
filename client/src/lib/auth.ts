import type { QueryClient } from "@tanstack/react-query";

import { http, tokenStore } from "./api";
import type { Business, Profile } from "./types";

export type Me = {
  user: Profile;
  roles: string[];
  member: {
    id: string;
    role: string;
    branch_id: string | null;
    display_name: string;
    is_active: boolean;
    business_id: string;
    business: Business;
  } | null;
};

export const meQuery = { queryKey: ["me"], queryFn: () => http.get<Me>("/auth/me"), staleTime: 0 } as const;

export async function signIn(identifier: string, password: string): Promise<void> {
  const { token } = await http.post<{ token: string }>("/auth/login", { identifier, password });
  tokenStore.set(token);
}

export function startSession(token: string) {
  tokenStore.set(token);
}

/** Forgets the session and every cached answer that belonged to it. */
export async function signOut(queryClient: QueryClient): Promise<void> {
  await queryClient.cancelQueries();
  tokenStore.clear();
  queryClient.clear();
}

export const isSignedIn = () => tokenStore.get() !== null;
