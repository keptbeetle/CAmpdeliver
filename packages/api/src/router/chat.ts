import type { TRPCRouterRecord } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { desc, eq, sql } from "@acme/db";
import { chatMessages, orders, profiles } from "@acme/db/schema";

import { recordAction } from "../services/campus-enforcement";
import { sendExpoPushNotifications } from "../services/push-notification";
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
          clientMessageId: z.string().uuid().optional(),
          message: z.string().trim().min(1).max(1000),
        })
        .strict(),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.transaction(async (tx) => {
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
        // Retry after a lost response must return the original row, even
        // if the handover completed while the phone was offline.
        if (input.clientMessageId) {
          const [prior] = await tx
            .select()
            .from(chatMessages)
            .where(eq(chatMessages.id, input.clientMessageId));
          if (prior) {
            if (
              prior.orderId !== input.orderId ||
              prior.senderId !== ctx.user.id ||
              prior.message !== input.message
            )
              throw new TRPCError({
                code: "CONFLICT",
                message: "Message ID already used.",
              });
            return { message: prior, recipient: null };
          }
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
        await recordAction(tx, ctx.user.id, "chat");
        const [message] = await tx
          .insert(chatMessages)
          .values({
            orderId: input.orderId,
            id: input.clientMessageId,
            senderId: ctx.user.id,
            message: input.message,
          })
          .returning();
        if (!message) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        return {
          message,
          recipient:
            order.buyerId === ctx.user.id ? order.delivererId : order.buyerId,
        };
      });
      if (result.recipient) {
        try {
          const [peer] = await ctx.db
            .select({ token: profiles.pushToken })
            .from(profiles)
            .where(eq(profiles.id, result.recipient));
          if (peer?.token)
            await sendExpoPushNotifications([
              {
                to: peer.token,
                title: "New order message",
                body: "Tap to open your order chat.",
                data: {
                  type: "ORDER_CHAT",
                  orderId: input.orderId,
                  recipientId: result.recipient,
                  url: `/order/${input.orderId}/chat`,
                },
              },
            ]);
        } catch {
          console.warn("Chat notification failed after message was saved.");
        }
      }
      return result.message;
    }),
} satisfies TRPCRouterRecord;
