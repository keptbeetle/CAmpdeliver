import assert from "node:assert/strict";
import test from "node:test";

import {
  begin,
  canCancel,
  demoLogin,
  lines,
  questTime,
  sampleCode,
  simulate,
  subtotal,
} from "../src/demo/simulation.ts";

test("public logins match only the two exact pairs, ignoring email case and outer whitespace", () => {
  assert.equal(demoLogin("  Buyer@CampDeliver.TEST ", "BuyerDemo1!"), "buyer");
  assert.equal(
    demoLogin("deliverer@campdeliver.test", "DelivererDemo2!"),
    "deliverer",
  );
  for (const password of [
    "",
    "buyerdemo1!",
    "BuyerDemo1! ",
    "DelivererDemo2!",
  ]) {
    assert.equal(demoLogin("buyer@campdeliver.test", password), "invalid");
  }
  assert.equal(
    demoLogin("deliverer@campdeliver.test", "BuyerDemo1!"),
    "invalid",
  );
  assert.equal(demoLogin("admin@campdeliver.test", "BuyerDemo1!"), "invalid");
});

test("the demo passwords do not intercept normal college or phone logins", () => {
  for (const id of [
    "buyer@iiitdmj.ac.in",
    "+919123456789",
    "buyer@campdeliver.test.example",
  ]) {
    assert.equal(demoLogin(id, "BuyerDemo1!"), null);
    assert.equal(demoLogin(id, "DelivererDemo2!"), null);
  }
});

const now = 100;
const buyer = () => begin("buyer", now);
const courier = () => begin("deliverer", now);
const add = (s, id = "wrap") => simulate(s, { type: "quantity", id, delta: 1 });
const place = (s) => simulate(s, { type: "place", now });
const advance = (s, code = sampleCode) =>
  simulate(s, { type: "advance", role: s.role, stage: s.stage, now, code });
const partner = (s) => simulate(s, { type: "partner", stage: s.stage, now });
const flip = (s) => simulate(s, { type: "switch" });
const message = (s, text) => simulate(s, { type: "message", text });

test("each visitor starts with a fresh private cart and cannot place an empty or duplicate order", () => {
  const a = buyer(),
    b = buyer();
  assert.equal(place(a).stage, -1);
  assert.equal(add(a, "unknown"), a);
  const cart = add(add(a));
  assert.equal(subtotal(cart), 13000);
  assert.equal(subtotal(b), 0);
  const order = place(cart);
  assert.equal(place(order), order);
  assert.equal(add(order), order);
  assert.equal(subtotal(courier()), 9500);
  assert.equal(lines(a).length, 0);
});
test("item and total limits, removal, and sample destinations are enforced", () => {
  let s = buyer();
  for (let i = 0; i < 5; i++) s = add(s);
  assert.equal(s.quantities.wrap, 4);
  assert.match(s.error, /limit/);
  for (let i = 0; i < 3; i++) s = add(s, "noodles");
  assert.equal(s.quantities.noodles, 2);
  assert.match(s.error, /500/);
  const next = simulate(s, { type: "quantity", id: "wrap", delta: -1 });
  assert.equal(next.error, "");
  assert.equal(simulate(next, { type: "stop", index: 22 }), next);
  const order = place(simulate(next, { type: "stop", index: 2 }));
  assert.equal(order.stop, 2);
  assert.equal(simulate(order, { type: "stop", index: 0 }), order);
});
test("both profiles can complete the whole flow without network or another visitor", () => {
  const a = place(add(buyer()));
  assert.equal(advance(a), a);
  const accepted = partner(a);
  assert.equal(
    simulate(accepted, { type: "partner", stage: 0, now }),
    accepted,
  );
  const available = partner(accepted);
  assert.equal(partner(available), available);
  let s = advance(available);
  assert.equal(s.stage, 3);
  assert.equal(canCancel(s), false);
  for (let i = 3; i < 8; i++) s = partner(s);
  assert.equal(s.stage, 8);
  assert.equal(partner(s), s);
  assert.equal(s.role, "buyer");
  const reset = simulate(s, { type: "restart", now });
  assert.deepEqual(reset, buyer());
});
test("wrong handover code, skipped stages and repeated payment are harmless", () => {
  let s = courier();
  assert.equal(
    simulate(s, {
      type: "advance",
      stage: 6,
      role: "deliverer",
      code: sampleCode,
      now,
    }),
    s,
  );
  s = advance(advance(s));
  assert.equal(advance(s), s);
  s = partner(s);
  for (let i = 3; i < 6; i++) s = advance(s);
  const wrong = advance(s, "0000");
  assert.match(wrong.error, /match/);
  assert.equal(wrong.stage, 6);
  const payment = advance(wrong);
  assert.equal(payment.stage, 7);
  const done = advance(payment);
  assert.equal(done.stage, 8);
  assert.equal(advance(done), done);
});
test("cancellation and expiry are terminal and checked at tap time", () => {
  const expired = simulate(courier(), {
    type: "advance",
    role: "deliverer",
    stage: 0,
    now: now + questTime,
  });
  assert.equal(expired.stage, -3);
  assert.equal(advance(expired), expired);
  assert.equal(simulate(expired, { type: "cancel" }), expired);
  const accepted = advance(courier());
  assert.equal(canCancel(accepted), true);
  const cancelled = simulate(accepted, { type: "cancel" });
  assert.equal(cancelled.stage, -2);
  assert.equal(advance(cancelled), cancelled);
  const approved = partner(advance(accepted));
  assert.equal(simulate(flip(approved), { type: "cancel" }).stage, 3);
});
test("messages are bounded, only shared across roles in one active demo, and cleared on restart", () => {
  let s = courier();
  assert.equal(message(s, "before acceptance"), s);
  s = advance(s);
  assert.equal(message(s, " "), s);
  assert.equal(message(s, "x".repeat(241)), s);
  s = flip(message(s, " At the gate "));
  assert.deepEqual(s.messages, [{ role: "deliverer", text: "At the gate" }]);
  assert.deepEqual(courier().messages, []);
  for (let i = 0; i < 48; i++) s = message(s, String(i));
  assert.equal(s.messages.length, 40);
  assert.deepEqual(simulate(s, { type: "restart", now }).messages, []);
});
