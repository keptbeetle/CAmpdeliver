import type { TRPCRouterRecord } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { desc, eq, sql } from "@acme/db";
import { chatMessages, orders } from "@acme/db/schema";

import { protectedProcedure } from "../trpc";

export const chatRouter = {
  getMessages: protectedProcedure
    .input(z.object({ orderId: z.string().uuid() }).strict())
    .query(async ({ ctx, input }) => {
      // Select only participant IDs so legacy orders remain readable while a
      // payment-schema rollout is pending.
      const [order] = await ctx.db
        .select({ buyerId: orders.buyerId, delivererId: orders.delivererId })
        .from(orders)
        .where(eq(orders.id, input.orderId))
        .limit(1);

      if (!order) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Order not found",
        });
      }

      if (order.buyerId !== ctx.user.id && order.delivererId !== ctx.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You do not have access to this chat",
        });
      }

      const messages = await ctx.db.query.chatMessages.findMany({
        where: eq(chatMessages.orderId, input.orderId),
        orderBy: [desc(chatMessages.createdAt)],
        with: {
          sender: {
            columns: {
              id: true,
              name: true,
              avatarUrl: true,
              role: true,
            },
          },
        },
      });

      return messages;
    }),

  sendMessage: protectedProcedure
    .input(
      z
        .object({
          orderId: z.string().uuid(),
          message: z.string().trim().min(1).max(1000),
        })
        .strict(),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${input.orderId}, 0))`,
        );
        const [order] = await tx
          .select({
            buyerId: orders.buyerId,
            delivererId: orders.delivererId,
            status: orders.status,
          })
          .from(orders)
          .where(eq(orders.id, input.orderId))
          .limit(1)
          .for("update");
        if (!order)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Order not found",
          });
        if (
          order.buyerId !== ctx.user.id &&
          order.delivererId !== ctx.user.id
        ) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You do not have access to this chat",
          });
        }
        if (
          !order.delivererId ||
          ![
            "ACCEPTED",
            "ITEM_AVAILABLE",
            "PURCHASED",
            "ON_THE_WAY",
            "NEAR_YOU",
          ].includes(order.status)
        ) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "This order conversation is read-only.",
          });
        }
        const [message] = await tx
          .insert(chatMessages)
          .values({
            orderId: input.orderId,
            senderId: ctx.user.id,
            message: input.message,
          })
          .returning();
        return message;
      });
    }),
} satisfies TRPCRouterRecord;
