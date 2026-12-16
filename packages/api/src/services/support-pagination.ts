import { z } from "zod";

// tRPC infinite queries attach a direction even when no cursor is supplied.
export const supportPage = z
  .object({
    cursor: z.string().uuid().nullish(),
    direction: z.enum(["forward", "backward"]).optional(),
  })
  .strict();
