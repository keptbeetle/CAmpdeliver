export const maxDishes = 8;
export const defaultQuantity = 20;
export const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export function validHours(start?: string | null, end?: string | null) {
  return (
    (!start && !end) ||
    Boolean(
      start &&
        end &&
        timePattern.test(start) &&
        timePattern.test(end) &&
        start !== end,
    )
  );
}
export function takingOrders(
  c: { isActive: boolean; opensAt?: string | null; closesAt?: string | null },
  date = new Date(),
) {
  if (!c.isActive) return false;
  const { opensAt: start, closesAt: end } = c;
  if (!start && !end) return true;
  if (!start || !end || !validHours(start, end)) return false;
  // IST is UTC+05:30 year-round. Closing time is exclusive.
  const now = new Date(date.getTime() + 330 * 60000)
    .toISOString()
    .slice(11, 16);
  return start < end ? now >= start && now < end : now >= start || now < end;
}
export function foodLimit(paid: number) {
  return paid >= 15 ? 75000 : paid >= 3 ? 60000 : 50000;
}
export interface CartLine {
  id: string;
  price: number;
  quantity: number;
  maxQuantity: number;
  name: string;
  canteenId: string;
  canteenName: string;
}
export function cartProblem(items: CartLine[], limit: number) {
  if (items.length > maxDishes)
    return "Choose up to " + maxDishes + " different dishes.";
  let sum = 0;
  const ids = new Set<string>();
  for (const item of items) {
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      !Number.isSafeInteger(item.price) ||
      item.price < 1 ||
      !Number.isSafeInteger(item.maxQuantity) ||
      item.maxQuantity < 1 ||
      item.canteenId !== items[0]?.canteenId ||
      ids.has(item.id)
    )
      return "This cart needs refreshing. Please add the dishes again.";
    if (item.quantity > item.maxQuantity)
      return item.name + " has a limit of " + item.maxQuantity + " per order.";
    sum += item.quantity * item.price;
    ids.add(item.id);
  }
  return sum > limit
    ? "Your food limit is ₹" + limit / 100 + ". Delivery is charged separately."
    : null;
}
export function restoredCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (
        v: unknown,
      ): v is Omit<CartLine, "maxQuantity"> & { maxQuantity?: unknown } =>
        Boolean(
          v &&
            typeof v === "object" &&
            "id" in v &&
            typeof v.id === "string" &&
            "name" in v &&
            typeof v.name === "string" &&
            "canteenId" in v &&
            typeof v.canteenId === "string" &&
            "canteenName" in v &&
            typeof v.canteenName === "string" &&
            "price" in v &&
            typeof v.price === "number" &&
            Number.isSafeInteger(v.price) &&
            v.price > 0 &&
            "quantity" in v &&
            typeof v.quantity === "number" &&
            Number.isSafeInteger(v.quantity) &&
            v.quantity > 0,
        ),
    )
    .map((v) => ({
      ...v,
      maxQuantity:
        typeof v.maxQuantity === "number" &&
        Number.isSafeInteger(v.maxQuantity) &&
        v.maxQuantity > 0
          ? v.maxQuantity
          : defaultQuantity,
    }));
}
export const usageRules = [
  [
    "Ordering on campus",
    "Use your own verified college account. Give a reachable phone number and choose a delivery point within the 1 km campus area. Never use another student’s identity.",
  ],
  [
    "Dish limits and hours",
    "Choose up to eight different dishes from one canteen. Each dish has its own maximum. Daily hours use Indian Standard Time. If a canteen unexpectedly closes or a dish runs out, contact the other student by chat or call and cancel before purchase.",
  ],
  [
    "Your food limit",
    "The food subtotal starts at ₹500 per order. After 3 completed, paid orders it rises to ₹600, and after 15 to ₹750. Delivery is extra. Finish your current order or delivery before starting another.",
  ],
  [
    "Before spending money",
    "Check the order and confirm availability. Wait for the buyer’s approval in the app before paying the canteen. For orders requiring approval, the buyer has 90 seconds. Once approved, the buyer cannot cancel. A deliverer may cancel only if no money has been spent.",
  ],
  [
    "Handover and cash",
    "Meet at the agreed pin. Share the code in person only when the food is there. Pay the displayed total in cash after code verification. The deliverer must confirm payment only after receiving it.",
  ],
  [
    "Problems and disputes",
    "If payment or handover fails, contact the other student and report the issue from the order. An unresolved order stays active for review. A report alone does not establish fault. Contact Student support to request a review.",
  ],
  [
    "Fair use",
    "Do not place fake orders, abandon quests, share false locations or send abusive messages. You may place up to five orders and accept up to five quests per 10 minutes. Three buyer cancellations after acceptance in 24 hours pause new orders for six hours. System and deliverer cancellations do not count.",
  ],
  [
    "Messages and support",
    "Send up to 15 order messages in 30 seconds and 10 support messages in a minute. Up to five reports and three feedback submissions are allowed in 24 hours.",
  ],
  [
    "Account access",
    "Keep passwords and email codes private. You can request a signup code once a minute. The app allows 12 sign-in attempts in five minutes. Five wrong handover codes pause verification for 15 minutes. Check Settings for unfamiliar sessions and sign out other devices if needed.",
  ],
] as const;

export function reviewCart(
  items: CartLine[],
  menu:
    | readonly {
        id: string;
        price: number;
        maxQuantity: number;
        isAvailable: boolean;
        name: string;
      }[]
    | undefined,
) {
  if (!menu) return null;
  const adjusted: CartLine[] = [];
  const changes: string[] = [];
  for (const item of items) {
    const live = menu.find((v) => v.id === item.id);
    if (!live?.isAvailable) {
      changes.push(item.name + " is unavailable");
      continue;
    }
    if (
      live.price !== item.price ||
      live.name !== item.name ||
      live.maxQuantity !== item.maxQuantity
    )
      changes.push(
        live.name +
          " · ₹" +
          (live.price / 100).toFixed(2) +
          " each · limit " +
          live.maxQuantity,
      );
    adjusted.push({
      ...item,
      price: live.price,
      name: live.name,
      maxQuantity: live.maxQuantity,
    });
  }
  return changes.length ? { adjusted, message: changes.join(" • ") } : null;
}
export interface CheckoutIntent {
  checkoutId: string;
  expectedFeePaise: number;
  canteenId: string;
  items: { menuItemId: string; quantity: number; expectedPricePaise: number }[];
  deliveryLatitude: number;
  deliveryLongitude: number;
  deliveryLocationName: string;
}
export function checkoutIntent(
  prior: CheckoutIntent | null,
  next: CheckoutIntent,
) {
  // GPS can drift between taps. A retry sends the exact original payload.
  if (
    prior &&
    prior.canteenId === next.canteenId &&
    prior.deliveryLocationName === next.deliveryLocationName &&
    prior.expectedFeePaise === next.expectedFeePaise &&
    JSON.stringify(prior.items) === JSON.stringify(next.items) &&
    Math.abs(next.deliveryLatitude - prior.deliveryLatitude) < 0.0001 &&
    Math.abs(next.deliveryLongitude - prior.deliveryLongitude) < 0.0001
  )
    return prior;
  return next;
}

// Retain a retry only in this cart's lifetime. Precise drop-off coordinates
// never need to be written to local storage to survive screen navigation.
export function createCheckoutSession() {
  let pending: CheckoutIntent | null = null;
  return {
    prepareOrder: (input: CheckoutIntent) => {
      pending = checkoutIntent(pending, input);
      return pending;
    },
    reset() {
      pending = null;
    },
  };
}
