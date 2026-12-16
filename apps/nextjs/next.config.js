import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);

// Import env files to validate at build time. Use jiti so we can load .ts files in here.
await jiti.import("./src/env");

/** @type {import("next").NextConfig} */
const config = {
  // Serve the shared Expo client on initial visits and deep links. The Next
  // development server remains available for the legacy dashboard tests.
  async rewrites() {
    if (process.env.NODE_ENV === "development") return [];
    const screens = [
      "/",
      "/auth",
      "/quests",
      "/earnings",
      "/history_tab",
      "/checkout",
      "/profile",
      "/notifications",
      "/help",
      "/feedback",
      "/privacy",
      "/support",
      "/admin/:screen",
      "/canteen/:id",
      "/orders/:id/status",
      "/order/:id/:screen",
    ];
    return {
      beforeFiles: [
        ...screens.map((source) => ({
          source,
          destination: "/student-app/index.html",
        })),
        { source: "/_expo/:path*", destination: "/student-app/_expo/:path*" },
        { source: "/assets/:path*", destination: "/student-app/assets/:path*" },
      ],
    };
  },
  async redirects() {
    return process.env.NODE_ENV === "development"
      ? []
      : [{ source: "/orders", destination: "/history_tab", permanent: false }];
  },
  /** Enables hot reloading for local packages without a build step */
  transpilePackages: [
    "@acme/api",
    "@acme/auth",
    "@acme/db",
    "@acme/ui",
    "@acme/validators",
  ],

  /** We already do linting and typechecking as separate tasks in CI */
  typescript: { ignoreBuildErrors: true },
};

export default config;
