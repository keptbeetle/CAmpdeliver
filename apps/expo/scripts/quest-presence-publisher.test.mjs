import assert from "node:assert/strict";
import test from "node:test";

import { createLocationPublisher } from "../src/utils/location-publisher.ts";

const inside = { latitude: 23.176, longitude: 80.027 };
const outside = { latitude: 23.176, longitude: 80.026 };
const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function fixture(send) {
  let time = 0,
    nextId = 0;
  const timers = new Map(),
    sent = [],
    errors = [];
  const publisher = createLocationPublisher({
    intervalMs: 10_000,
    now: () => time,
    setTimer: (fn, ms) => {
      const id = ++nextId;
      timers.set(id, { fn, at: time + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    send: async (point) => {
      sent.push(point);
      if (send) await send(point);
    },
    onError: (error) => errors.push(error),
  });
  const advance = (ms) => {
    const end = time + ms;
    while (true) {
      const entry = [...timers]
        .filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!entry) break;
      timers.delete(entry[0]);
      time = entry[1].at;
      entry[1].fn();
    }
    time = end;
  };
  return { publisher, sent, errors, timers, advance };
}

test("a single movement sample inside the cooldown is eventually published", async () => {
  const f = fixture();
  f.publisher.publish(inside);
  await settle();
  f.advance(1000);
  f.publisher.publish(outside);
  await settle();
  assert.deepEqual(f.sent, [inside]);
  f.advance(9000);
  await settle();
  assert.deepEqual(f.sent, [inside, outside]);
});

test("samples received during a slow request coalesce to the latest point", async () => {
  let release;
  const f = fixture(async () => {
    if (!release)
      await new Promise((resolve) => {
        release = resolve;
      });
  });
  f.publisher.publish(inside);
  f.publisher.publish({ latitude: 23.176, longitude: 80.0265 });
  f.publisher.publish(outside);
  f.advance(10_000);
  release();
  await settle();
  assert.deepEqual(f.sent, [inside, outside]);
});

test("backgrounding cancels a queued movement and ignores later samples", async () => {
  const f = fixture();
  f.publisher.publish(inside);
  await settle();
  f.advance(1000);
  f.publisher.publish(outside);
  f.publisher.stop();
  f.publisher.publish(outside);
  f.advance(20_000);
  await settle();
  assert.deepEqual(f.sent, [inside]);
  assert.equal(f.timers.size, 0);
});

test("stopping during a request cannot publish its queued successor", async () => {
  let release;
  const f = fixture(async () => {
    await new Promise((resolve) => {
      release = resolve;
    });
  });
  f.publisher.publish(inside);
  f.publisher.publish(outside);
  f.publisher.stop();
  release();
  await settle();
  f.advance(20_000);
  assert.deepEqual(f.sent, [inside]);
});

test("a failed request does not lose the next valid sample", async () => {
  let calls = 0;
  const f = fixture(async () => {
    if (++calls === 1) throw new Error("temporary network error");
  });
  f.publisher.publish(inside);
  f.publisher.publish(outside);
  await settle();
  f.advance(10_000);
  await settle();
  assert.equal(f.errors.length, 1);
  assert.deepEqual(f.sent, [inside, outside]);
});

test("a stationary old sample is not replayed forever as fresh presence", async () => {
  const f = fixture();
  f.publisher.publish(inside);
  await settle();
  f.advance(60_000);
  await settle();
  assert.deepEqual(f.sent, [inside]);
  assert.equal(f.timers.size, 0);
});
