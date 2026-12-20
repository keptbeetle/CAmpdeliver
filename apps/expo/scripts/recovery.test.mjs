import assert from "node:assert/strict";
import test from "node:test";

import { apiFetch, networkState } from "../src/utils/network.ts";
import {
  findCheckout,
  profileGate,
  shouldResumeCheckout,
} from "../src/utils/recovery.ts";

test("a failed background refresh keeps the confirmed profile on both routes", () => {
  const cached = {
    data: { hasProfile: true },
    isPending: false,
    error: new Error("offline"),
  };
  assert.equal(profileGate(cached), "ready");
  assert.equal(profileGate({ ...cached, data: undefined }), "retry");
  assert.equal(
    profileGate({ ...cached, data: undefined, isPending: true, error: null }),
    "loading",
  );
  assert.equal(
    profileGate({ ...cached, data: { hasProfile: false }, error: null }),
    "setup",
  );
  for (const code of ["UNAUTHORIZED", "FORBIDDEN"]) {
    assert.equal(
      profileGate({ ...cached, error: { data: { code } } }),
      "expired",
    );
  }
});

test("only the buyer's exact checkout can resolve a missing response", () => {
  const other = { buyerId: "other", checkoutId: "lost" };
  const legacy = { buyerId: "me", checkoutId: null };
  const match = { buyerId: "me", checkoutId: "lost" };
  assert.equal(findCheckout([other, legacy], "me", "lost"), undefined);
  assert.equal(findCheckout([other, match], "me", "lost"), match);
  assert.equal(findCheckout([match], "me", "new"), undefined);
});

test("a fast read cannot clear the warning for another slow write", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const transport = t.mock.method(globalThis, "fetch", (_, options) =>
    options.method === "POST" ? pending : Promise.resolve({ status: 200 }),
  );
  const write = apiFetch("local", { method: "POST" });
  t.mock.timers.tick(4001);
  assert.equal(networkState(), "slow");
  await apiFetch("local");
  assert.equal(networkState(), "slow");
  finish({ status: 200 });
  await write;
  assert.equal(networkState(), "ok");
  assert.equal(transport.mock.callCount(), 2);
});

test("a timed out payment is never replayed and a successful read restores connectivity", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const transport = t.mock.method(
    globalThis,
    "fetch",
    (_, options) =>
      new Promise((resolve, reject) => {
        if (options.method !== "POST") return resolve({ status: 200 });
        options.signal.addEventListener("abort", () =>
          reject(new Error("lost reply")),
        );
      }),
  );
  const write = apiFetch("local", { method: "POST" });
  t.mock.timers.tick(25001);
  await assert.rejects(write, /connection/);
  assert.equal(networkState(), "unreachable");
  assert.equal(transport.mock.callCount(), 1);
  await apiFetch("local");
  assert.equal(networkState(), "ok");
});

test("a fresh cart ignores a previous finished checkout but still recovers active orders", () => {
  for (const status of ["DELIVERED", "CANCELLED", "COMPLETED", "FAILED"]) {
    assert.equal(shouldResumeCheckout(status, false), false);
    assert.equal(shouldResumeCheckout(status, true), true);
  }
  for (const status of ["BROADCASTED", "PAYMENT_DUE", "UNKNOWN"]) {
    assert.equal(shouldResumeCheckout(status, false), true);
  }
});
