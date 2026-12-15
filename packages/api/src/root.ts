import { authRouter } from "./router/auth";
import { canteenRouter } from "./router/canteen";
import { chatRouter } from "./router/chat";
import { landmarkRouter } from "./router/landmark";
import { menuRouter } from "./router/menu";
import { orderRouter } from "./router/order";
import { paymentRouter } from "./router/payment";
import { supportRouter } from "./router/support";
import { createTRPCRouter } from "./trpc";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  order: orderRouter,
  payment: paymentRouter,
  chat: chatRouter,
  support: supportRouter,
  canteen: canteenRouter,
  menu: menuRouter,
  landmark: landmarkRouter,
});

export type AppRouter = typeof appRouter;
