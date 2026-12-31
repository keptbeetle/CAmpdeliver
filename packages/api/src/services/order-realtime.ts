const orderUpdates = new Set([
  "order.acceptOrder",
  "order.confirmAvailability",
  "order.cancelOrder",
  "order.rejectOrder",
  "order.markPurchased",
  "order.authorizePurchase",
  "order.updateOrderStatus",
  "order.verifyDelivery",
  "order.confirmPaymentReceived",
  "order.reportPaymentIssue",
  "payment.chooseMethod",
  "payment.submitReference",
  "payment.adminResolvePaymentIssue",
  "payment.adminConfirmPayment",
  "payment.adminRejectPayment",
  "payment.adminCompleteRefund",
]);

/** Only successful, authorized mutations may publish these private hints. */
export function orderRealtimeMessage(path: string, input: unknown) {
  if (!input || typeof input !== "object" || !("orderId" in input)) return null;
  const { orderId } = input;
  if (
    typeof orderId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      orderId,
    )
  )
    return null;

  const topic = `order:${orderId}`;
  if (path === "order.updateLocation") {
    if (!("latitude" in input) || !("longitude" in input)) return null;
    const { latitude, longitude } = input;
    if (
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      Math.abs(latitude) > 90 ||
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      Math.abs(longitude) > 180
    )
      return null;
    return {
      topic,
      event: "location_update",
      payload: { latitude, longitude },
    };
  }
  if (path === "chat.sendMessage") {
    return { topic, event: "chat_update", payload: { refresh: true } };
  }
  if (orderUpdates.has(path)) {
    return { topic, event: "order_update", payload: { orderId } };
  }
  return null;
}
