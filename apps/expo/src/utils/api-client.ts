import { createTRPCClient, httpBatchLink, loggerLink } from "@trpc/client";
import superjson from "superjson";

import type { AppRouter } from "@acme/api";

import { getAuthAccessToken } from "./auth";
import { getBaseUrl } from "./base-url";
import { apiFetch } from "./network";

// The same authenticated transport is available to mounted screens and headless tasks.
export const apiClient = createTRPCClient<AppRouter>({
  links: [
    loggerLink({
      enabled: (opts) =>
        opts.direction === "up" &&
        process.env.NODE_ENV === "development" &&
        opts.path !== "auth.signInWithIdentifier",
      colorMode: "ansi",
    }),
    httpBatchLink({
      fetch: apiFetch,
      transformer: superjson,
      url: `${getBaseUrl()}/api/trpc`,
      async headers() {
        const token = await getAuthAccessToken();
        return {
          "x-trpc-source": "expo-react",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };
      },
    }),
  ],
});
