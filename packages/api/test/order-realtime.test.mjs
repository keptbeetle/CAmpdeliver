import assert from "node:assert/strict";
import test from "node:test";

import { orderRealtimeMessage } from "../src/services/order-realtime.ts";

const orderId = "fc269650-981b-4557-9ee8-c1e4bcdb2882";

test("only explicitly allowed mutation paths produce private refresh hints", () => {
  for (const path of [
    "order.acceptOrder",
    "order.verifyDelivery",
    "payment.adminResolvePaymentIssue",
  ]) {
    assert.deepEqual(orderRealtimeMessage(path, { orderId }), {
      topic: `order:${orderId}`,
      event: "order_update",
      payload: { orderId },
    });
  }
  for (const path of [
    "order.myOrders",
    "auth.updateProfile",
    "order.unknown",
    "chat.getMessages",
  ]) {
    assert.equal(orderRealtimeMessage(path, { orderId }), null);
  }
});

test("chat hints exclude private message content", () => {
  assert.deepEqual(
    orderRealtimeMessage("chat.sendMessage", {
      orderId,
      message: "private text",
    }),
    {
      topic: `order:${orderId}`,
      event: "chat_update",
      payload: { refresh: true },
    },
  );
});

test("location hints contain only valid coordinates", () => {
  assert.deepEqual(
    orderRealtimeMessage("order.updateLocation", {
      orderId,
      latitude: 23.1765,
      longitude: 80.0211,
      secret: true,
    }),
    {
      topic: `order:${orderId}`,
      event: "location_update",
      payload: { latitude: 23.1765, longitude: 80.0211 },
    },
  );
  for (const latitude of [null, NaN, Infinity, 91, "23"]) {
    assert.equal(
      orderRealtimeMessage("order.updateLocation", {
        orderId,
        latitude,
        longitude: 80,
      }),
      null,
    );
  }
  assert.equal(
    orderRealtimeMessage("order.updateLocation", {
      orderId,
      latitude: 23,
      longitude: -181,
    }),
    null,
  );
});

test("malformed input cannot choose an arbitrary channel", () => {
  for (const input of [
    null,
    undefined,
    {},
    "order:x",
    { orderId: "order:admin" },
    { orderId: "../secret" },
  ]) {
    assert.equal(orderRealtimeMessage("chat.sendMessage", input), null);
  }
});
