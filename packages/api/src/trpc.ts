/**
 * YOU PROBABLY DON'T NEED TO EDIT THIS FILE, UNLESS:
 * 1. You want to modify request context (see Part 1)
 * 2. You want to create a new middleware or type of procedure (see Part 3)
 *
 * tl;dr - this is where all the tRPC server stuff is created and plugged in.
 * The pieces you will need to use are documented accordingly near the end
 */
import type { User } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";

import { eq, sql } from "@acme/db";
import { db } from "@acme/db/client";
import { profiles } from "@acme/db/schema";

import { orderRealtimeMessage } from "./services/order-realtime";
import { getRequestAuthSource } from "./services/request-auth";

/**
 * 1. CONTEXT
 *
 * This section defines the "contexts" that are available in the backend API.
 *
 * These allow you to access things when processing a request, like the database, the session, etc.
 *
 * This helper generates the "internals" for a tRPC context. The API handler and RSC clients each
 * wrap this and provides the required context.
 *
 * @see https://trpc.io/docs/server/context
 */

export const createTRPCContext = async (opts: { headers: Headers }) => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing Supabase environment variables");
  }

  // Create client
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        const cookieHeader = opts.headers.get("cookie");
        if (!cookieHeader) return [];
        return cookieHeader.split(";").map((c) => {
          const [name, ...val] = c.trim().split("=");
          try {
            return {
              name: decodeURIComponent(name ?? ""),
              value: decodeURIComponent(val.join("=")),
            };
          } catch {
            return { name: name ?? "", value: val.join("=") };
          }
        });
      },
      setAll() {
        // Read-only context in tRPC request context
      },
    },
  });

  // Authenticate only when the request actually carries auth material.
  // Mobile public procedures such as sign-in have neither a Bearer token nor
  // cookies, so they must not pay for an unnecessary Supabase getUser() call.
  const authSource = getRequestAuthSource(opts.headers);
  let user: User | null = null;

  if (authSource?.type === "bearer") {
    const { data } = await supabase.auth.getUser(authSource.token);
    if (data.user) {
      user = data.user;
    }
  } else if (authSource?.type === "cookie") {
    // Server authorization must come from Supabase's verified user lookup.
    // getSession() only reads locally supplied session material and is not an
    // authorization source for protected/admin procedures.
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      user = data.user;
    }
  }

  // Only use the session claim to highlight this login. Identity comes from getUser above.
  let sessionId: string | null = null;
  if (user) {
    const token =
      authSource?.type === "bearer"
        ? authSource.token
        : (await supabase.auth.getSession()).data.session?.access_token;
    const encoded = token?.split(".")[1];
    if (encoded)
      try {
        const claim = JSON.parse(
          Buffer.from(encoded, "base64url").toString("utf8"),
        ) as { sub?: string; session_id?: string };
        if (claim.sub === user.id && typeof claim.session_id === "string")
          sessionId = claim.session_id;
      } catch {
        sessionId = null;
      }
  }
  return {
    userAgent: opts.headers.get("user-agent")?.slice(0, 240),
    sessionId,
    supabase,
    user,
    db,
  };
};
/**
 * 2. INITIALIZATION
 *
 * This is where the trpc api is initialized, connecting the context and
 * transformer
 */
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    data: {
      ...shape.data,
      zodError:
        error.cause instanceof ZodError
          ? z.flattenError(error.cause as ZodError<Record<string, unknown>>)
          : null,
    },
  }),
});

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these
 * a lot in the /src/server/api/routers folder
 */

/**
 * This is how you create new routers and subrouters in your tRPC API
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/**
 * Middleware for timing procedure execution and adding an articifial delay in development.
 *
 * You can remove this if you don't like it, but it can help catch unwanted waterfalls by simulating
 * network latency that would occur in production but not in local development.
 */
const timingMiddleware = t.middleware(
  async ({ next, path, type, ctx, getRawInput }) => {
    const start = Date.now();

    if (t._config.isDev) {
      // artificial delay in dev 100-500ms
      const waitMs = Math.floor(Math.random() * 400) + 100;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    const result = await next();

    // Publish after the business transaction commits. Client channel INSERT
    // authorization is cached at join time and cannot enforce per-event roles.
    // Protected mutations enforce those roles before a hint can reach this path.
    if (result.ok && type === "mutation" && ctx.user) {
      try {
        const message = orderRealtimeMessage(path, await getRawInput());
        if (message) {
          await ctx.db.execute(sql`select realtime.send(
          ${JSON.stringify(message.payload)}::text::jsonb,
          ${message.event}, ${message.topic}, true
        )`);
        }
      } catch (error) {
        // A failed refresh hint must not make a committed payment look failed.
        console.warn(`[Realtime] Could not publish ${path}:`, error);
      }
    }

    const end = Date.now();
    console.log(`[TRPC] ${path} took ${end - start}ms to execute`);

    return result;
  },
);

/**
 * Public (unauthed) procedure
 *
 * This is the base piece you use to build new queries and mutations on your
 * tRPC API. It does not guarantee that a user querying is authorized, but you
 * can still access user session data if they are logged in
 */
export const publicProcedure = t.procedure.use(timingMiddleware);

/**
 * Protected (authenticated) procedure
 *
 * If you want a query or mutation to ONLY be accessible to logged in users, use this. It verifies
 * the session is valid and guarantees `ctx.session.user` is not null.
 *
 * @see https://trpc.io/docs/procedures
 */
export const authenticatedProcedure = t.procedure
  .use(timingMiddleware)
  .use(({ ctx, next }) => {
    if (!ctx.user) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }
    return next({
      ctx: {
        user: ctx.user,
      },
    });
  });

/**
 * Protected (registered-account) procedure.
 *
 * A confirmed Supabase identity alone is not enough to use CAmpDeliver. This
 * second boundary blocks interrupted/abandoned email signups until the
 * application profile has been created.
 */
export const protectedProcedure = authenticatedProcedure.use(
  async ({ ctx, next }) => {
    const [profile] = await ctx.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, ctx.user.id))
      .limit(1);

    if (!profile) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Finish creating your CAmpDeliver profile before continuing.",
      });
    }

    return next({ ctx: { profile } });
  },
);

/**
 * Admin procedure
 *
 * Only accessible to users with the ADMIN role.
 */
export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.profile.role !== "ADMIN") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only administrators can perform this action",
    });
  }

  return next({
    ctx: {
      profile: ctx.profile,
    },
  });
});
