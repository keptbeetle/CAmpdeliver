import type { InboxItem } from "./inbox";

export function validId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
  );
}

export function inboxRoute(
  item: Pick<InboxItem, "kind" | "orderId">,
  admin: boolean,
) {
  const id = item.orderId;
  switch (item.kind) {
    case "quest":
      return "/quests";
    case "canteen":
      return "/";
    case "earnings":
      return "/earnings";
    case "support":
      return "/support?tab=chat";
    case "admin":
      return admin ? "/admin/payments" : "/notifications";
    case "adminSupport":
      return admin
        ? validId(id)
          ? "/admin/support?studentId=" + id
          : "/admin/support"
        : "/notifications";
    case "chat":
      return validId(id) ? "/order/" + id + "/chat" : "/history_tab";
    case "tracker":
      return validId(id) ? "/order/" + id + "/tracker" : "/history_tab";
    default:
      return validId(id) ? "/orders/" + id + "/status" : "/history_tab";
  }
}

// Only known internal destinations are navigable, including legacy URL-only pushes.
export function notificationRoute(
  data: Record<string, unknown>,
  admin: boolean,
) {
  const type =
    typeof data.type === "string" ? data.type.trim().toUpperCase() : "";
  const url = typeof data.url === "string" ? data.url : "";
  const match = /^\/(orders|order)\/([^/]+)\/(chat|tracker|status)$/.exec(url);
  const orderId = validId(data.orderId) ? data.orderId : (match?.[2] ?? "");
  const route = (kind: InboxItem["kind"]) =>
    inboxRoute({ kind, orderId }, admin);
  if (
    [
      "NEW_QUEST",
      "NEW_QUEST_CANDIDATE",
      "QUEST",
      "QUEST_AVAILABLE",
      "NEARBY_QUEST",
      "QUEST_ALERT",
    ].includes(type)
  )
    return route("quest");
  if (
    [
      "CANTEEN_AVAILABLE",
      "CANTEEN_OPEN",
      "CANTEEN_OPENED",
      "CANTEEN_ACTIVE",
      "CANTEEN_OPENING",
      "CANTEEN_NOW_AVAILABLE",
      "CANTEEN_AVAILABILITY",
    ].includes(type)
  )
    return route("canteen");
  if (type === "CANTEEN_UNAVAILABLE") return "/";
  if (type === "ADMIN_SUPPORT")
    return inboxRoute(
      {
        kind: "adminSupport",
        orderId: validId(data.studentId) ? data.studentId : "",
      },
      admin,
    );
  if (type === "SUPPORT_REPLY") return route("support");
  if (type === "ADMIN_PAYMENT_REVIEW" || type === "ADMIN_SETTLEMENT_REVIEW")
    return route("admin");
  if (type === "SETTLEMENT_PAID" || type === "SETTLEMENT_ON_HOLD")
    return route("earnings");
  if (
    [
      "ORDER_CHAT",
      "NEW_MESSAGE",
      "CHAT",
      "CHAT_MESSAGE",
      "NEW_CHAT_MESSAGE",
    ].includes(type)
  )
    return route("chat");
  if (type === "LIVE_TRACKING" || type === "ORDER_TRACKING")
    return route("tracker");
  if (
    /^(ORDER_|PAYMENT_|DIRECT_PAYMENT_|REFUND_|HANDOVER_)/.test(type) ||
    [
      "ACCEPTED",
      "ITEM_AVAILABLE",
      "PURCHASE_APPROVED",
      "ITEMS_AVAILABLE",
      "PURCHASED",
      "ON_THE_WAY",
      "NEAR_YOU",
      "DELIVERED",
      "FAILED",
      "CANCELLED",
    ].includes(type)
  )
    return route("order");
  if (match && validId(orderId))
    return route(
      match[3] === "chat"
        ? "chat"
        : match[3] === "tracker"
          ? "tracker"
          : "order",
    );
  if (url === "/admin/payments") return route("admin");
  if (url === "/admin/support") return route("adminSupport");
  if (
    [
      "/",
      "/quests",
      "/earnings",
      "/history_tab",
      "/notifications",
      "/support",
      "/help",
    ].includes(url)
  )
    return url;
  return validId(orderId) ? route("order") : "/notifications";
}
