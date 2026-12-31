import assert from "node:assert/strict";
import test from "node:test";

import { askBao, questions } from "../src/utils/bao-help.ts";
import {
  guideAfterOrder,
  orderGuide,
  tourKey,
  tours,
} from "../src/utils/bao-tour.ts";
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
        "PURCHASE_APPROVED",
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
    ["support", "/support?tab=chat", ["SUPPORT_REPLY"]],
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

test("Bao hands off unknown questions without sending the question as a link", () => {
  for (const question of ["unknown feature", "???", "is there"]) {
    const response = askBao(question, []);
    assert.equal(response.handoff, true);
    assert.ok(
      response.links?.every((link) => !link.path.includes(question)) ?? true,
    );
  }
  assert.equal(askBao("Find a sandwich").handoff, true);
  for (const question of [
    ...questions,
    "Message admin",
    "Report a problem",
    "Find food",
    "FAQs",
  ])
    assert.ok(!askBao(question).handoff);
  assert.ok(
    !askBao("sandwich", [
      {
        id: "a",
        name: "Campus",
        menuItems: [{ name: "Sandwich", price: 5500, isAvailable: true }],
      },
    ]).handoff,
  );
});

test("Bao searches the confirmed diet, including for dishes with ambiguous names", () => {
  const meal = { name: "Roll", price: 2400, isAvailable: true };
  const menus = [
    {
      id: "c",
      name: "Cafe",
      menuItems: [
        { ...meal, diet: "veg" },
        { ...meal, diet: "nonVeg" },
        { ...meal, name: "Veg Roll", diet: null },
        { ...meal, diet: "veg", isAvailable: false },
      ],
    },
  ];
  for (const [query, diet] of [
    ["veg roll", "veg"],
    ["non veg roll", "nonVeg"],
    ["non-veg", "nonVeg"],
  ]) {
    const reply = askBao(query, menus);
    assert.deepEqual(
      reply.links.map((link) => link.path),
      ["/canteen/c?dish=Roll&diet=" + diet],
    );
  }
  assert.equal(askBao("send feedback").links[0].path, "/feedback");
});

test("Bao guides are scoped by account and milestone", () => {
  const keys = new Set();
  for (const user of ["first", "second"]) {
    for (const tour of Object.keys(tours)) {
      keys.add(tourKey(user, tour));
      assert.ok(
        tours[tour].every(([pose, title, body]) => pose && title && body),
      );
    }
  }
  assert.equal(keys.size, 6);
});
test("only a new order in the matching role starts an order tour", () => {
  assert.equal(orderGuide("historical", true, false), null);
  guideAfterOrder("purchase", "buyer");
  assert.equal(orderGuide("purchase", false, true), null);
  assert.equal(orderGuide("purchase", true, false), "buyer");
  guideAfterOrder("quest", "deliverer");
  assert.equal(orderGuide("purchase", true, false), null);
  assert.equal(orderGuide("quest", false, true), "deliverer");
  assert.equal(orderGuide("quest", true, false), null);
});
