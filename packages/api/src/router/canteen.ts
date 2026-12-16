import type { TRPCRouterRecord } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import { and, eq, isNotNull, sql } from "@acme/db";
import { canteens, profiles } from "@acme/db/schema";

import { feedMenu } from "../services/menu-diet";
import { sendExpoPushNotifications } from "../services/push-notification";
import { adminProcedure, protectedProcedure, publicProcedure } from "../trpc";

export const canteenRouter = {
  listActive: publicProcedure.query(({ ctx }) => {
    return ctx.db.query.canteens.findMany({
      where: eq(canteens.isActive, true),
      orderBy: (canteens, { desc }) => [desc(canteens.createdAt)],
    });
  }),
  listActiveWithMenu: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.query.canteens.findMany({
      where: eq(canteens.isActive, true),
      with: {
        menuItems: {
          orderBy: (menuItems, { asc }) => [asc(menuItems.name)],
        },
      },
      orderBy: (canteens, { asc }) => [asc(canteens.name)],
    });
    return rows.map(({ menuItems, ...canteen }) => ({
      ...canteen,
      ...feedMenu(menuItems),
    }));
  }),
  listAll: adminProcedure.query(({ ctx }) => {
    return ctx.db.query.canteens.findMany({
      orderBy: (canteens, { desc }) => [desc(canteens.createdAt)],
    });
  }),
  create: adminProcedure
    .input(
      z.object({
        name: z.string().min(1),
        latitude: z.number(),
        longitude: z.number(),
        radius: z.number().optional().default(50),
        isActive: z.boolean().optional().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [newCanteen] = await ctx.db
        .insert(canteens)
        .values({
          name: input.name,
          latitude: input.latitude,
          longitude: input.longitude,
          radius: input.radius,
          isActive: input.isActive,
        })
        .returning();
      return newCanteen;
    }),
  update: adminProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1).optional(),
        latitude: z.number().optional(),
        longitude: z.number().optional(),
        radius: z.number().optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...updates } = input;
      const { updatedCanteen, reopened } = await ctx.db.transaction(
        async (tx) => {
          const [previous] = await tx
            .select({ active: canteens.isActive })
            .from(canteens)
            .where(eq(canteens.id, id))
            .for("update");
          const [updatedCanteen] = await tx
            .update(canteens)
            .set(updates)
            .where(eq(canteens.id, id))
            .returning();
          if (!previous || !updatedCanteen)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Canteen not found",
            });
          return {
            updatedCanteen,
            reopened: !previous.active && updatedCanteen.isActive,
          };
        },
      );
      if (reopened) {
        // Only students who enabled alerts for this specific canteen.
        try {
          const subscribers = await ctx.db
            .select({ id: profiles.id, token: profiles.pushToken })
            .from(profiles)
            .where(
              and(
                isNotNull(profiles.pushToken),
                eq(profiles.deliveryNotificationsEnabled, true),
                sql`${profiles.deliveryCanteenIds} @> ${JSON.stringify([id])}::jsonb`,
              ),
            );
          await sendExpoPushNotifications(
            subscribers.flatMap((user) =>
              user.token
                ? [
                    {
                      to: user.token,
                      title: updatedCanteen.name + " is open",
                      body: "Tap to browse campus menus.",
                      data: {
                        type: "CANTEEN_AVAILABLE",
                        url: "/",
                        canteenId: id,
                        recipientId: user.id,
                      },
                    },
                  ]
                : [],
            ),
          );
        } catch {
          console.warn("Could not send canteen availability alerts.");
        }
      }
      return updatedCanteen;
    }),
  delete: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [deletedCanteen] = await ctx.db
        .delete(canteens)
        .where(eq(canteens.id, input.id))
        .returning();

      if (!deletedCanteen) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Canteen not found",
        });
      }

      return { success: true };
    }),
} satisfies TRPCRouterRecord;
