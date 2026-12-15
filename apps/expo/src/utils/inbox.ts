import type { RouterOutputs } from "~/utils/api";

type Order = RouterOutputs["order"]["myOrders"][number];
type Message = RouterOutputs["chat"]["getMessages"][number];

export interface InboxItem {
  id: string;
  at: number;
  kind:
    | "canteen"
    | "support"
    | "adminSupport"
    | "tracker"
    | "order"
    | "chat"
    | "quest"
    | "issue"
    | "payment"
    | "admin"
    | "earnings";
  title: string;
  detail: string;
  orderId: string;
  status: string;
}

const titles: Record<string, string> = {
  BROADCASTED: "Looking for a deliverer",
  ACCEPTED: "A deliverer accepted your order",
  ITEM_AVAILABLE: "Your items are available",
  PURCHASED: "Your order was purchased",
  ON_THE_WAY: "Your food is on the way",
  NEAR_YOU: "Your deliverer is nearby",
  PAYMENT_DUE: "Payment due at handover",
  DELIVERED: "Order delivered",
  CANCELLED: "Order cancelled",
  FAILED: "Order needs review",
  PREPARING: "Order in preparation",
  COMPLETED: "Delivery complete",
};

const deliveryTitles: Record<string, string> = {
  ACCEPTED: "You accepted a delivery",
  ITEM_AVAILABLE: "Items confirmed",
  PURCHASED: "Purchase confirmed",
  ON_THE_WAY: "Delivery in progress",
  NEAR_YOU: "Ready for handover",
  PAYMENT_DUE: "Collect payment from the buyer",
  DELIVERED: "Delivery complete",
};

function timestamp(date: Date) {
  return new Date(date).getTime();
}

// One current status per order. Location updates also change updatedAt, so it
// must never be part of a read receipt or create a new badge.
export function orderUpdates(order: Order, userId: string): InboxItem[] {
  const { id, status, canteenName } = order;
  const delivering = order.delivererId === userId;
  if (!delivering && order.buyerId !== userId) return [];
  const milestones: Record<string, Date | null> = {
    BROADCASTED: order.createdAt,
    ACCEPTED: order.acceptedAt,
    ITEM_AVAILABLE: order.itemsAvailableAt,
    PURCHASED: order.purchasedAt,
    PAYMENT_DUE: order.otpVerifiedAt,
    DELIVERED: order.deliveredAt ?? order.paymentReceivedAt,
    CANCELLED: order.cancelledAt,
  };
  const base = { orderId: id, detail: canteenName, status };
  const entries: InboxItem[] = [
    {
      ...base,
      id: id + "." + status,
      kind: "order",
      at: timestamp(milestones[status] ?? order.updatedAt),
      title:
        (delivering ? deliveryTitles[status] : undefined) ??
        titles[status] ??
        "Order updated",
    },
  ];
  const review = order.paymentIssueResolvedAt ?? order.paymentIssueAt;
  if (review) {
    entries.push({
      ...base,
      id: id + ".issue." + timestamp(review),
      kind: "issue",
      at: timestamp(review),
      title: order.paymentIssueResolvedAt
        ? "Handover issue reviewed"
        : "Handover issue reported",
    });
  }
  return entries;
}

export function chatUpdate(
  order: Order,
  message: Message | undefined,
  userId: string,
): InboxItem | null {
  if (!message || message.senderId === userId || order.id !== message.orderId)
    return null;
  return {
    id: "chat." + message.id,
    kind: "chat",
    at: timestamp(message.createdAt),
    title:
      order.buyerId === userId
        ? "Message from your deliverer"
        : "Message from the buyer",
    detail: order.canteenName,
    orderId: order.id,
    status: order.status,
  };
}

export function recentInbox(
  items: InboxItem[],
  readIds: string[],
  now: number,
) {
  const read = new Set(readIds);
  return items
    .filter((item) => Number.isFinite(item.at))
    .sort((a, b) => b.at - a.at)
    .slice(0, 25)
    .map((item) => ({
      ...item,
      unread: !read.has(item.id) && item.at >= now - 24 * 60 * 60 * 1000,
    }));
}

export function readReceipts(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids))
      return ids.filter((id): id is string => typeof id === "string");
  } catch {
    /* Invalid local state can be rebuilt from current activity. */
  }
  return [];
}

export function addReceipts(current: string[], ids: string[]) {
  return Array.from(new Set([...ids, ...current])).slice(0, 32);
}
