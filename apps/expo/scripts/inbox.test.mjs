import assert from "node:assert/strict";
import test from "node:test";

import {
  deviceAlert,
  mergeDeviceAlerts,
  readDeviceAlerts,
} from "../src/utils/device-alerts.ts";
import {
  addReceipts,
  chatUpdate,
  orderUpdates,
  readReceipts,
  recentInbox,
} from "../src/utils/inbox.ts";

const now = Date.parse("2026-12-15T08:00:00Z");
const order = {
  id: "one",
  canteenName: "Central",
  buyerId: "buyer",
  delivererId: "student",
  status: "ON_THE_WAY",
  createdAt: new Date(now - 3600000),
  updatedAt: new Date(now),
  otp: "1234",
};

test("only participants see their order update and the wording follows their role", () => {
  assert.deepEqual(orderUpdates(order, "someone"), []);
  assert.equal(
    orderUpdates(order, "buyer")[0].title,
    "Your food is on the way",
  );
  assert.equal(orderUpdates(order, "student")[0].title, "Delivery in progress");
  assert.ok(!JSON.stringify(orderUpdates(order, "buyer")).includes("1234"));
});

test("GPS updates stay read but a new order stage becomes unread", () => {
  const first = orderUpdates(order, "buyer")[0];
  const read = addReceipts([], [first.id]);
  const move = orderUpdates(
    { ...order, updatedAt: new Date(now + 5000) },
    "buyer",
  );
  assert.equal(recentInbox(move, read, now + 5000)[0].unread, false);
  const next = orderUpdates({ ...order, status: "NEAR_YOU" }, "buyer");
  assert.equal(recentInbox(next, read, now + 5000)[0].unread, true);
});

test("a new incoming message has its own receipt and no private text", () => {
  const message = {
    id: "first",
    orderId: "one",
    senderId: "student",
    message: "secret",
    createdAt: new Date(now),
  };
  const incoming = chatUpdate(order, message, "buyer");
  assert.ok(incoming);
  assert.ok(!JSON.stringify(incoming).includes("secret"));
  assert.equal(chatUpdate(order, message, "student"), null);
  assert.equal(
    chatUpdate(order, { ...message, orderId: "another" }, "buyer"),
    null,
  );
  const second = chatUpdate(order, { ...message, id: "second" }, "buyer");
  assert.equal(recentInbox([second], [incoming.id], now)[0].unread, true);
});

test("marking all read includes payment issues and a later resolution is new", () => {
  const reported = { ...order, paymentIssueAt: new Date(now) };
  const items = orderUpdates(reported, "buyer");
  const receipts = addReceipts(
    [],
    items.map((item) => item.id),
  );
  assert.equal(items.length, 2);
  assert.ok(recentInbox(items, receipts, now).every((item) => !item.unread));
  const resolved = orderUpdates(
    { ...reported, paymentIssueResolvedAt: new Date(now + 1000) },
    "buyer",
  );
  assert.equal(recentInbox(resolved, receipts, now + 1000)[0].unread, true);
});
test("read state tolerates invalid storage and history does not flood the badge", () => {
  assert.deepEqual(readReceipts("not JSON"), []);
  assert.deepEqual(readReceipts('[1,"chat.message",null]'), ["chat.message"]);
  const old = orderUpdates(
    { ...order, updatedAt: new Date(now - 86400001) },
    "buyer",
  );
  assert.equal(recentInbox(old, [], now)[0].unread, false);
});

test("the inbox merges duplicate quests and only shows relevant payment alerts", () => {
  const id = "12345678-1234-1234-1234-123456789012";
  const quest = deviceAlert("NEW_QUEST", id, now);
  const review = deviceAlert("ADMIN_PAYMENT_REVIEW", id, now);
  const payment = deviceAlert("REFUND_COMPLETED", id, now);
  const entries = readDeviceAlerts(
    JSON.stringify([quest, review, payment, {}, null]),
  );
  assert.equal(entries.length, 3);
  assert.equal(deviceAlert("NEW_QUEST_CANDIDATE", id, now), null);
  assert.equal(deviceAlert("ORDER_DELIVERED", id, now), null);
  assert.deepEqual(
    mergeDeviceAlerts(entries, { [id]: now }, new Map(), false, now).map(
      (x) => x.kind,
    ),
    ["quest"],
  );
  assert.deepEqual(
    mergeDeviceAlerts(
      entries,
      {},
      new Map([[id, "Campus Café"]]),
      false,
      now,
    ).map((x) => x.kind),
    ["payment"],
  );
  assert.deepEqual(
    mergeDeviceAlerts(entries, {}, new Map(), true, now + 86400000).map(
      (x) => x.kind,
    ),
    ["admin"],
  );
});
