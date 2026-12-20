import { QueryClient } from "@tanstack/react-query";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";

import type { AppRouter } from "@acme/api";

import { apiClient } from "./api-client";

export const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: "always", retry: false },
    queries: {
      networkMode: "always",
      refetchOnReconnect: true,
      refetchOnWindowFocus: true,
      retry: 2,
      retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2_000),
      // Keep last-known reads in memory for short outages. The session
      // provider clears the cache before a different user enters the app.
      gcTime: 15 * 60_000,
      staleTime: 10_000,
    },
  },
});

/**
 * A set of typesafe hooks for consuming your API.
 */
export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: apiClient,
  queryClient,
});

export type { RouterInputs, RouterOutputs } from "@acme/api";
