import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { db } from "@acme/db/client";
import { and, count, eq, isNotNull, sql } from "@acme/db";
import { campusActions, campusAuthWindows, orders } from "@acme/db/schema";

import { foodLimit } from "./campus-rules";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function allowance(conn: typeof db | Tx, id: string) {
  const [result] = await conn
    .select({ paid: count() })
    .from(orders)
    .where(
      and(
        eq(orders.buyerId, id),
        eq(orders.status, "DELIVERED"),
        isNotNull(orders.paymentReceivedAt),
      ),
    );
  const paid = result?.paid ?? 0;
  return { paid, foodLimitPaise: foodLimit(paid) };
}

const windows = {
  checkout: [5, 600],
  quest: [5, 600],
  chat: [15, 30],
  message: [10, 60],
  feedback: [3, 86400],
  report: [5, 86400],
} as const;
export async function recordAction(
  tx: Tx,
  user: string,
  kind: keyof typeof windows,
) {
  const [max, seconds] = windows[kind];
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${user}, 93))`,
  );
  await tx.execute(
    sql`delete from public.campus_actions where user_id=${user} and occurred_at < now()-interval '24 hours'`,
  );
  const [row] = await tx
    .select({ n: count() })
    .from(campusActions)
    .where(
      sql` user_id=${user} and category=${kind} and occurred_at>now()-make_interval(secs=>${seconds}::int)`,
    );
  if (row && row.n >= max)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "You’ve reached the limit of " +
        max +
        " " +
        (kind === "checkout"
          ? "orders"
          : kind === "quest"
            ? "quest acceptances"
            : kind + " submissions") +
        " per " +
        (seconds === 86400
          ? "24 hours"
          : seconds === 600
            ? "10 minutes"
            : seconds + " seconds") +
        ". Please try again later.",
    });
  await tx.execute(
    sql`insert into public.campus_actions(user_id,category) values (${user},${kind})`,
  );
}
export async function checkCancellations(tx: Tx, id: string) {
  // Anchor the 24-hour window to the last cancellation, so aging out
  // an earlier cancellation cannot cut a six-hour pause short.
  const [row] = await tx
    .select({ until: sql<string | null>`max(cancelled_at)+interval '6 hours'` })
    .from(orders)
    .where(
      sql` buyer_id=${id} and cancelled_by='BUYER' and accepted_at is not null and cancelled_at > (
        select max(cancelled_at) from public.orders
        where buyer_id=${id} and cancelled_by='BUYER' and accepted_at is not null
      )-interval '24 hours'`,
    )
    .having(sql`count(*)>=3 and max(cancelled_at)>now()-interval '6 hours'`);
  if (row?.until)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "After three cancellations following acceptance, ordering is paused until " +
        new Date(row.until).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        }) +
        " IST. Contact Student support for help.",
    });
}

// Only store a digest of the normalized identity. Expiry and counting share
// one database clock across all server instances.
export async function authWindow(
  conn: typeof db,
  email: string,
  action: "signup" | "login",
) {
  const bucket = createHash("sha256")
    .update(action + "|" + email.toLowerCase())
    .digest("hex");
  const seconds = action === "signup" ? 60 : 300;
  const maximum = action === "signup" ? 1 : 12;
  const window = campusAuthWindows;
  const [row] = await conn
    .insert(window)
    .values({
      bucket,
      expiresAt: sql`now()+make_interval(secs=>${seconds}::int)`,
      attempts: 1,
    })
    .onConflictDoUpdate({
      target: window.bucket,
      set: {
        attempts: sql`case when ${window.expiresAt} <= now() then 1 else ${window.attempts}+1 end`,
        expiresAt: sql`case when ${window.expiresAt} <= now() then excluded.expires_at else ${window.expiresAt} end`,
      },
    })
    .returning({ attempts: window.attempts });
  if (row && row.attempts > maximum)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        action === "signup"
          ? "Wait a minute before requesting another code."
          : "Too many sign-in attempts. Try again in five minutes.",
    });
  await conn.execute(
    sql`delete from public.campus_auth_windows where expires_at<now()`,
  );
}
