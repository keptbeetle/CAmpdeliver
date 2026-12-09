import assert from "node:assert/strict";
import test from "node:test";

import { retryTransaction } from "../src/services/transaction-retry.ts";

test("retries a rolled-back deadlock through driver error wrappers", async () => {
  let calls = 0;
  const waits = [];
  const value = await retryTransaction(
    async () => {
      if (++calls < 3)
        throw new Error("query failed", { cause: { code: "40P01" } });
      return "committed once";
    },
    async (ms) => {
      waits.push(ms);
    },
  );
  assert.equal(value, "committed once");
  assert.equal(calls, 3);
  assert.deepEqual(waits, [50, 100]);
});

test("exhausted serialization conflicts remain failures", async () => {
  let calls = 0;
  const error = { code: "40001" };
  await assert.rejects(
    retryTransaction(
      async () => {
        calls++;
        throw error;
      },
      async () => {},
    ),
    (e) => e === error,
  );
  assert.equal(calls, 3);
});

test("does not retry authorization, validation, uniqueness or network errors", async () => {
  for (const code of ["FORBIDDEN", "23505", "ECONNRESET", "BAD_REQUEST"]) {
    let calls = 0;
    const error = { code };
    await assert.rejects(
      retryTransaction(
        async () => {
          calls++;
          throw error;
        },
        async () => {},
      ),
      (e) => e === error,
    );
    assert.equal(calls, 1);
  }
});
