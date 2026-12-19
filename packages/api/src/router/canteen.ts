import type { TRPCRouterRecord } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import { and, eq, isNotNull, sql } from "@acme/db";
import { canteens, profiles } from "@acme/db/schema";

import {
  takingOrders,
  timePattern,
  validHours,
} from "../services/campus-rules";
import { feedMenu } from "../services/menu-diet";
import { sendExpoPushNotifications } from "../services/push-notification";
import { adminProcedure, protectedProcedure, publicProcedure } from "../trpc";

const hours = {
  opensAt: z.string().regex(timePattern).nullable().optional(),
  closesAt: z.string().regex(timePattern).nullable().optional(),
};
function paired(input: { opensAt?: string | null; closesAt?: string | null }) {
  return (
    (input.opensAt === undefined) === (input.closesAt === undefined) &&
    validHours(input.opensAt, input.closesAt)
  );
}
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
      z
        .object({
          ...hours,
          name: z.string().trim().min(1).max(100),
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
          radius: z.number().int().min(1).max(1000).optional().default(50),
          isActive: z.boolean().optional().default(true),
        })
        .refine(paired, "Set both times in HH:mm format, or leave both blank."),
    )
    .mutation(async ({ ctx, input }) => {
      const [newCanteen] = await ctx.db
        .insert(canteens)
        .values({
          opensAt: input.opensAt,
          closesAt: input.closesAt,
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
      z
        .object({
          id: z.string().uuid(),
          ...hours,
          name: z.string().trim().min(1).max(100).optional(),
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
          radius: z.number().int().min(1).max(1000).optional(),
          isActive: z.boolean().optional(),
        })
        .refine(paired, "Set both times in HH:mm format, or leave both blank."),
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
            reopened: !previous.active && takingOrders(updatedCanteen),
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
