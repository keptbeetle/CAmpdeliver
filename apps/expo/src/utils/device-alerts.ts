import type { InboxItem } from "./inbox";

// Order status pushes are already represented by myOrders. Only retain
// additional events, with no notification text, URLs or payment details.
const extraAlerts = {
  CANTEEN_AVAILABLE: ["canteen", "A canteen is now available"],
  NEW_QUEST: ["quest", "Nearby quest alert"],
  ADMIN_PAYMENT_REVIEW: ["admin", "Payment verification needed"],
  ADMIN_SETTLEMENT_REVIEW: ["admin", "Settlement review requested"],
  SETTLEMENT_PAID: ["earnings", "Settlement paid"],
  SETTLEMENT_ON_HOLD: ["earnings", "Reimbursement on hold"],
  PAYMENT_VERIFIED: ["payment", "Payment verified"],
  PAYMENT_REJECTED: ["payment", "Payment reference needs attention"],
  REFUND_REQUIRED: ["payment", "Refund requested"],
  REFUND_COMPLETED: ["payment", "Refund completed"],
} as const;
type AlertName = keyof typeof extraAlerts;
type StoredAlert = [AlertName, string, number];

export const deviceAlertsKey = (userId: string) =>
  "campdeliver.alerts.v1." + userId;

export function deviceAlert(
  type: unknown,
  orderId: unknown,
  at: unknown,
): StoredAlert | null {
  if (
    typeof type !== "string" ||
    !Object.hasOwn(extraAlerts, type) ||
    typeof orderId !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(orderId) ||
    typeof at !== "number" ||
    !Number.isFinite(at)
  )
    return null;
  return [type as AlertName, orderId, at];
}

export function readDeviceAlerts(raw: string | null): StoredAlert[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const alerts: StoredAlert[] = [];
    for (const entry of parsed) {
      if (!Array.isArray(entry)) continue;
      const result = deviceAlert(entry[0], entry[1], entry[2]);
      if (result) alerts.push(result);
    }
    return alerts;
  } catch {
    return [];
  }
}

export function mergeDeviceAlerts(
  stored: StoredAlert[],
  nearby: Record<string, number>,
  owned: Map<string, string>,
  admin: boolean,
  now: number,
): InboxItem[] {
  const result: InboxItem[] = [];
  const questTimes = { ...nearby };
  for (const [type, orderId, at] of stored) {
    const [kind, title] = extraAlerts[type];
    if (kind === "canteen") {
      result.push({
        kind,
        title,
        orderId,
        id: "canteen." + orderId + "." + at,
        at,
        detail: "Browse campus menus",
        status: "",
      });
      continue;
    }
    if (kind === "quest") {
      if (at > now - 7200000) questTimes[orderId] = at;
      continue;
    }
    if (kind === "admin" ? !admin : !owned.has(orderId)) continue;
    result.push({
      kind,
      title,
      orderId,
      id: orderId + "." + type,
      at,
      status: "",
      detail:
        kind === "admin" ? "Admin payments" : (owned.get(orderId) ?? "Order"),
    });
  }
  for (const [orderId, at] of Object.entries(questTimes)) {
    if (!owned.has(orderId))
      result.push({
        id: "quest." + orderId,
        kind: "quest",
        at,
        title: "Nearby quest alert",
        detail: "Check which pickups are still available.",
        orderId,
        status: "",
      });
  }
  return result;
}
