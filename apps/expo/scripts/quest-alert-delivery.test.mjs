import assert from "node:assert/strict";
import test from "node:test";

import { createQuestAlertDelivery } from "../src/background/quest-alert-delivery.ts";

const alert = {
  orderId: "order-a",
  canteenId: "canteen-a",
  canteenName: "Amul Store",
  deliveryFeePaise: 500,
  expiresAtMs: 10_000,
};

function fixture(overrides = {}) {
  const ledgers = new Map();
  const notifications = [];
  const deps = {
    now: () => 100,
    read: async (id) => ledgers.get(id) ?? null,
    write: async (id, raw) => {
      ledgers.set(id, raw);
    },
    schedule: async (id, candidate) => {
      notifications.push([id, candidate.orderId]);
    },
    ...overrides,
  };
  return {
    deliver: createQuestAlertDelivery(deps),
    deps,
    ledgers,
    notifications,
  };
}

test("simultaneous push and geofence callbacks produce one alert", async () => {
  const f = fixture();
  const results = await Promise.all(
    Array.from({ length: 20 }, () => f.deliver("user-a", alert)),
  );
  assert.equal(results.filter(Boolean).length, 1);
  assert.deepEqual(f.notifications, [["user-a", "order-a"]]);
});

test("different pending orders survive concurrent ledger updates", async () => {
  const f = fixture();
  await Promise.all([
    f.deliver("user-a", alert),
    f.deliver("user-a", { ...alert, orderId: "order-b" }),
  ]);
  assert.deepEqual(Object.keys(JSON.parse(f.ledgers.get("user-a"))).sort(), [
    "order-a",
    "order-b",
  ]);
});

test("notification history persists across runtime restarts", async () => {
  const f = fixture();
  await f.deliver("user-a", alert);
  const restarted = createQuestAlertDelivery(f.deps);
  assert.equal(await restarted("user-a", alert), false);
  assert.equal(f.notifications.length, 1);
});

test("one account's alert cannot suppress another account", async () => {
  const f = fixture();
  assert.equal(await f.deliver("user-a", alert), true);
  assert.equal(await f.deliver("user-b", alert), true);
  assert.equal(f.notifications.length, 2);
});

test("expired quests never notify, including expiry during storage access", async () => {
  const f = fixture();
  assert.equal(
    await f.deliver("user-a", { ...alert, expiresAtMs: 100 }),
    false,
  );
  let now = 1;
  const delayed = fixture({
    now: () => now,
    read: async () => {
      now = 100;
      return null;
    },
  });
  assert.equal(
    await delayed.deliver("user-a", { ...alert, expiresAtMs: 50 }),
    false,
  );
  assert.equal(delayed.notifications.length, 0);
});

test("a failed notification is retryable and does not poison subsequent work", async () => {
  let attempts = 0;
  const f = fixture({
    schedule: async () => {
      if (++attempts === 1) throw new Error("channel unavailable");
    },
  });
  await assert.rejects(f.deliver("user-a", alert), /channel unavailable/);
  assert.equal(await f.deliver("user-a", alert), true);
  assert.equal(attempts, 2);
});

test("malformed and expired history cannot permanently suppress a live quest", async () => {
  const f = fixture();
  f.ledgers.set("user-a", "invalid json");
  assert.equal(await f.deliver("user-a", alert), true);
  f.ledgers.set(
    "user-a",
    JSON.stringify({ "order-b": -10_000_000, corrupt: "bad" }),
  );
  assert.equal(
    await f.deliver("user-a", { ...alert, orderId: "order-b" }),
    true,
  );
});
