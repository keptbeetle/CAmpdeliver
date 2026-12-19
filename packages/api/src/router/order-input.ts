import { z } from "zod/v4";

import { maxDishes } from "../services/campus-rules.ts";

const latitudeSchema = z.number().finite().min(-90).max(90);
const longitudeSchema = z.number().finite().min(-180).max(180);

export const createOrderInputSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            menuItemId: z.string().uuid(),
            quantity: z.number().int().positive(),
            expectedPricePaise: z.number().int().positive().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(maxDishes),
    checkoutId: z.string().uuid().optional(),
    expectedFeePaise: z.number().int().nonnegative().optional(),
    canteenId: z.string().uuid(),
    deliveryLocationName: z.string().trim().min(1).max(200),
    deliveryLatitude: latitudeSchema,
    deliveryLongitude: longitudeSchema,
  })
  .strict();

export const updateDelivererLocationInputSchema = z
  .object({
    orderId: z.string().uuid(),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
  })
  .strict();
