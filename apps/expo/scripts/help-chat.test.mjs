import assert from "node:assert/strict";
import test from "node:test";

import { askBao, questions } from "../src/utils/bao-help.ts";
import { mergeChat, reconcileChat } from "../src/utils/chat-outbox.ts";
import { deviceAlert, mergeDeviceAlerts } from "../src/utils/device-alerts.ts";
import {
  inboxRoute,
  notificationRoute,
} from "../src/utils/notification-route.ts";

const orderId = "cb351d71-2fbd-4cea-a1d7-ed63b528fc81";
const status = "/orders/" + orderId + "/status";

test("notification taps and bell rows have the same destination, even with an order ID and stale URL", () => {
  for (const [kind, path, events] of [
    [
      "quest",
      "/quests",
      ["NEW_QUEST", "NEW_QUEST_CANDIDATE", "QUEST_AVAILABLE"],
    ],
    [
      "canteen",
      "/",
      ["CANTEEN_AVAILABLE", "CANTEEN_OPEN", "CANTEEN_UNAVAILABLE"],
    ],
    ["chat", "/order/" + orderId + "/chat", ["ORDER_CHAT", "NEW_MESSAGE"]],
    ["tracker", "/order/" + orderId + "/tracker", ["LIVE_TRACKING"]],
    [
      "order",
      status,
      [
        "ORDER_ACCEPTED",
        "ITEMS_AVAILABLE",
        "ORDER_DELIVERED",
        "ORDER_CANCELLED",
        "PURCHASED",
        "ON_THE_WAY",
        "NEAR_YOU",
        "DELIVERED",
      ],
    ],
    [
      "payment",
      status,
      [
        "PAYMENT_VERIFIED",
        "PAYMENT_REJECTED",
        "REFUND_COMPLETED",
        "REFUND_REQUIRED",
      ],
    ],
    ["earnings", "/earnings", ["SETTLEMENT_PAID", "SETTLEMENT_ON_HOLD"]],
    [
      "admin",
      "/admin/payments",
      ["ADMIN_PAYMENT_REVIEW", "ADMIN_SETTLEMENT_REVIEW"],
    ],
    ["support", "/support", ["SUPPORT_REPLY"]],
    ["adminSupport", "/admin/support?studentId=" + orderId, ["ADMIN_SUPPORT"]],
  ]) {
    assert.equal(inboxRoute({ kind, orderId }, true), path);
    for (const type of events) {
      const payload = { type, orderId, studentId: orderId, url: status };
      assert.equal(notificationRoute(payload, true), path, type);
      assert.equal(
        notificationRoute(payload, false),
        kind.startsWith("admin") ? "/notifications" : path,
        type,
      );
    }
  }
});
test("legacy, missing and unsafe notification destinations", () => {
  for (const url of [
    "/quests",
    "/",
    "/earnings",
    status,
    "/order/" + orderId + "/chat",
  ])
    assert.equal(notificationRoute({ url }, false), url);
  for (const url of [
    "https://example.com",
    "//example.com",
    "/admin/support",
    "/admin/payments",
    "/orders/../status",
    42,
  ])
    assert.equal(notificationRoute({ url }, false), "/notifications");
  assert.equal(
    notificationRoute({ type: "ORDER_CHAT", orderId: "invalid" }, false),
    "/history_tab",
  );
  assert.equal(
    notificationRoute({ type: "ADMIN_SUPPORT", studentId: "../" }, true),
    "/admin/support",
  );
  assert.equal(notificationRoute({}, false), "/notifications");
  const [canteen] = mergeDeviceAlerts(
    [deviceAlert("CANTEEN_AVAILABLE", orderId, 123)],
    {},
    new Map(),
    false,
    123,
  );
  assert.equal(inboxRoute(canteen, false), "/");
});
test("optimistic messages stay distinct and a server echo wins even before the send resolves", () => {
  const draft = {
    id: "a",
    senderId: "buyer",
    message: "Hello",
    createdAt: new Date(),
    delivery: "sending",
  };
  const another = { ...draft, id: "b" };
  const local = [another, draft];
  const saved = { ...draft, delivery: undefined };
  const failed = reconcileChat(local, draft);
  assert.equal(failed[1].delivery, "failed");
  assert.deepEqual(mergeChat([saved], failed), [another, saved]);
  assert.equal(reconcileChat(failed, draft, saved)[1].delivery, "sent");
  assert.deepEqual(mergeChat([saved], local), [another, saved]);
});
test("Bao offers offline guides, never sends a report automatically and filters unavailable dishes", () => {
  for (const question of questions)
    assert.ok(askBao(question).links?.length, question);
  assert.equal(askBao("Report a problem").links[0].path, "/support?report=1");
  assert.equal(askBao("Message admin").links[0].path, "/support");
  assert.match(askBao("find coffee").text, /connection/);
  const menu = [
    {
      name: "Central",
      id: "one",
      menuItems: [
        { name: "Cold Coffee", isAvailable: true, price: 3500 },
        { name: "Hot Coffee", isAvailable: false, price: 2000 },
      ],
    },
  ];
  assert.deepEqual(askBao("find coffee", menu).links, [
    {
      label: "Cold Coffee · ₹35.00 · Central",
      path: "/canteen/one?dish=Cold%20Coffee",
    },
  ]);
  assert.match(askBao("hot coffee", menu).text, /couldn’t find/);
});
