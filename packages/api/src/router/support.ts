import type { TRPCRouterRecord } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { and, desc, eq, inArray, isNull, ne, or, sql } from "@acme/db";
import { supportMessages as messages, orders, profiles } from "@acme/db/schema";

import { recordAction } from "../services/campus-enforcement";
import { sendExpoPushNotifications } from "../services/push-notification";
import { supportPage as page } from "../services/support-pagination";
import { adminProcedure, protectedProcedure } from "../trpc";

const thread = z.object({ studentId: z.string().uuid().optional() }).strict();

function owner(profile: { id: string; role: string }, studentId?: string) {
  if (!studentId) return profile.id;
  if (profile.role !== "ADMIN" || profile.id === studentId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This conversation is private.",
    });
  }
  return studentId;
}

const pageSize = 20;

function results<T extends { id: string }>(rows: T[]) {
  const items = rows.slice(0, pageSize);
  return {
    items,
    nextCursor: rows.length > pageSize ? items.at(-1)?.id : undefined,
  };
}

// Keep timestamp precision in PostgreSQL and never resolve a cursor from a
// different account. Inserts at the top cannot shift subsequent pages.
function before(
  table: typeof orders | typeof messages,
  cursor: string | null | undefined,
  scope: ReturnType<typeof and>,
) {
  if (!cursor) return undefined;
  return sql`(${table.createdAt},${table.id}) < (
    select ${table.createdAt},${table.id} from ${table}
    where ${and(scope, eq(table.id, cursor))}
 )`;
}

function involved(userId: string) {
  return or(eq(orders.buyerId, userId), eq(orders.delivererId, userId));
}

export const supportRouter = {
  // List only the details needed to identify an order. Never return codes or coordinates.
  orders: protectedProcedure.input(page).query(async ({ ctx, input }) => {
    const scope = involved(ctx.user.id);
    const rows = await ctx.db
      .select({
        id: orders.id,
        canteenName: orders.canteenName,
        status: orders.status,
        createdAt: orders.createdAt,
        buyer: sql<boolean>`${orders.buyerId} = ${ctx.user.id}`,
      })
      .from(orders)
      .where(and(scope, before(orders, input.cursor, scope)))
      .orderBy(desc(orders.createdAt), desc(orders.id))

      .limit(pageSize + 1);
    return results(rows);
  }),

  reports: protectedProcedure
    .input(page.extend({ team: z.boolean().default(false) }))
    .query(async ({ ctx, input }) => {
      if (input.team && ctx.profile.role !== "ADMIN")
        throw new TRPCError({ code: "FORBIDDEN" });
      const scope = and(
        eq(messages.kind, "report"),
        input.team
          ? ne(messages.studentId, ctx.user.id)
          : eq(messages.studentId, ctx.user.id),
      );
      const rows = await ctx.db
        .select({
          id: messages.id,
          studentId: messages.studentId,
          name: profiles.name,
          orderId: messages.orderId,
          canteenName: orders.canteenName,
          createdAt: messages.createdAt,
          readAt: messages.readAt,
          message: messages.message,
        })
        .from(messages)
        .innerJoin(profiles, eq(profiles.id, messages.studentId))
        .leftJoin(orders, eq(orders.id, messages.orderId))
        .where(and(scope, before(messages, input.cursor, scope)))
        .orderBy(desc(messages.createdAt), desc(messages.id))

        .limit(pageSize + 1);
      return results(rows);
    }),

  history: protectedProcedure
    .input(
      thread.extend({ limit: z.number().int().min(1).max(500).default(60) }),
    )
    .query(async ({ ctx, input }) => {
      const studentId = owner(ctx.profile, input.studentId);
      return ctx.db
        .select()
        .from(messages)
        .where(eq(messages.studentId, studentId))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(input.limit);
    }),

  // Only return the most recent row per student to the team inbox.
  inbox: adminProcedure.query(async ({ ctx }) => {
    const latest = ctx.db
      .selectDistinctOn([messages.studentId], {
        studentId: messages.studentId,
        id: messages.id,
        kind: messages.kind,
        message: messages.message,
        createdAt: messages.createdAt,
        readAt: messages.readAt,
        name: profiles.name,
      })
      .from(messages)
      .innerJoin(profiles, eq(profiles.id, messages.studentId))
      .where(ne(messages.studentId, ctx.user.id))
      .orderBy(messages.studentId, desc(messages.createdAt), desc(messages.id))
      .as("latest");
    return ctx.db.select().from(latest).orderBy(desc(latest.createdAt));
  }),

  unread: protectedProcedure.query(async ({ ctx }) => {
    const admin = ctx.profile.role === "ADMIN";
    return ctx.db
      .select({
        id: messages.id,
        studentId: messages.studentId,
        kind: messages.kind,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(
        and(
          isNull(messages.readAt),
          or(
            and(
              eq(messages.studentId, ctx.user.id),
              eq(messages.kind, "reply"),
            ),
            admin
              ? and(
                  ne(messages.studentId, ctx.user.id),
                  inArray(messages.kind, ["message", "report", "feedback"]),
                )
              : undefined,
          ),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(25);
  }),

  read: protectedProcedure
    .input(thread.extend({ ids: z.array(z.string().uuid()).min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const studentId = owner(ctx.profile, input.studentId);
      await ctx.db
        .update(messages)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(messages.studentId, studentId),
            inArray(messages.id, input.ids),
            isNull(messages.readAt),
            input.studentId
              ? inArray(messages.kind, ["message", "report", "feedback"])
              : eq(messages.kind, "reply"),
          ),
        );
    }),

  send: protectedProcedure
    .input(
      thread.extend({
        id: z.string().uuid(),
        message: z.string().trim().min(1).max(1000),
        report: z.boolean().optional(),
        feedback: z.boolean().optional(),
        orderId: z.string().uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const studentId = owner(ctx.profile, input.studentId);
      if (input.feedback && (input.report || input.orderId || input.studentId))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Feedback must be sent separately from reports and replies.",
        });
      if (input.orderId && (!input.report || input.studentId))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Select an order only for a student report.",
        });
      const kind = input.studentId
        ? "reply"
        : input.report
          ? "report"
          : input.feedback
            ? "feedback"
            : "message";
      const result = await ctx.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${studentId}, 2))`,
        );
        const [prior] = await tx
          .select()
          .from(messages)
          .where(eq(messages.id, input.id));
        if (prior) {
          if (
            prior.studentId !== studentId ||
            prior.senderId !== ctx.user.id ||
            prior.message !== input.message ||
            prior.orderId !== (input.orderId ?? null) ||
            prior.kind !== kind
          )
            throw new TRPCError({
              code: "CONFLICT",
              message: "Message ID already used.",
            });
          return { row: prior, created: false };
        }
        // Older app versions submit general reports without order references.
        if (input.orderId) {
          const [order] = await tx
            .select({ id: orders.id })
            .from(orders)
            .where(and(eq(orders.id, input.orderId), involved(ctx.user.id)))
            .for("share");
          if (!order)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Order unavailable for this account.",
            });
        }
        if (input.studentId) {
          const [existing] = await tx
            .select({ id: messages.id })
            .from(messages)
            .where(eq(messages.studentId, studentId))
            .limit(1);
          if (!existing)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Conversation not found.",
            });
        }
        if (kind !== "reply") await recordAction(tx, ctx.user.id, kind);
        const [row] = await tx
          .insert(messages)
          .values({
            id: input.id,
            studentId,
            orderId: input.orderId,
            senderId: ctx.user.id,
            kind,
            message: input.message,
          })
          .returning();
        if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        return { row, created: true };
      });
      if (result.created) {
        try {
          const recipients = await ctx.db
            .select({ id: profiles.id, token: profiles.pushToken })
            .from(profiles)
            .where(
              input.studentId
                ? eq(profiles.id, studentId)
                : eq(profiles.role, "ADMIN"),
            );
          await sendExpoPushNotifications(
            recipients.flatMap(({ id, token }) =>
              !token || id === ctx.user.id
                ? []
                : [
                    {
                      to: token,
                      title:
                        kind === "reply"
                          ? "Admin replied"
                          : kind === "report"
                            ? "New problem report"
                            : kind === "feedback"
                              ? "New app feedback"
                              : "New support message",
                      body: "Open CampDeliver to read the conversation.",
                      data: {
                        type:
                          kind === "reply" ? "SUPPORT_REPLY" : "ADMIN_SUPPORT",
                        studentId,
                        recipientId: id,
                      },
                    },
                  ],
            ),
          );
        } catch {
          console.warn("Support notification failed after message was saved.");
        }
      }
      return result.row;
    }),
} satisfies TRPCRouterRecord;
