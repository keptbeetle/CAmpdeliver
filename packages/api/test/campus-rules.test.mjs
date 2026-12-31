import assert from "node:assert/strict";
import test from "node:test";

import {
  cartProblem,
  checkoutIntent,
  createCheckoutSession,
  foodLimit,
  restoredCart,
  reviewCart,
  takingOrders,
  validHours,
} from "../src/services/campus-rules.ts";

const roti = {
  name: "Roti",
  quantity: 30,
  maxQuantity: 30,
  price: 500,
  id: "one",
  canteenId: "hall",
  canteenName: "Hall",
};
test("quantity belongs to the dish, totals to the buyer", () => {
  assert.equal(cartProblem([roti], 50000), null);
  assert.match(cartProblem([{ ...roti, quantity: 31 }], 50000), /30/);
  assert.match(cartProblem([{ ...roti, maxQuantity: 4 }], 50000), /4/);
  assert.match(
    cartProblem(
      Array.from({ length: 9 }, (_, i) => ({ ...roti, id: String(i) })),
      50000,
    ),
    /8/,
  );
  assert.equal(
    cartProblem([{ ...roti, quantity: 1, price: 50000 }], 50000),
    null,
  );
  assert.match(
    cartProblem([{ ...roti, quantity: 1, price: 50001 }], 50000),
    /500/,
  );
  assert.deepEqual(
    [0, 2, 3, 14, 15].map(foodLimit),
    [50000, 50000, 60000, 60000, 75000],
  );
});
test("closed, all-day, daytime and overnight in India", () => {
  const open = (opensAt, closesAt, utc, isActive = true) =>
    takingOrders(
      { opensAt, closesAt, isActive },
      new Date("2026-01-01T" + utc + ":00Z"),
    );
  assert.equal(open(null, null, "12:00"), true);
  assert.equal(open(null, null, "12:00", false), false);
  assert.equal(open("07:30", "09:00", "02:00"), true);
  assert.equal(open("07:30", "09:00", "03:30"), false);
  assert.equal(open("20:00", "01:00", "19:00"), true);
  assert.equal(open("20:00", "01:00", "19:30"), false);
  assert.equal(validHours("09:00", "09:00"), false);
  assert.equal(validHours("24:00", "12:00"), false);
  assert.equal(validHours("20:00", null), false);
});
test("saved carts need review when price, maximum, or availability change", () => {
  assert.deepEqual(restoredCart([null, {}, { ...roti, quantity: -1 }, roti]), [
    roti,
  ]);
  assert.equal(reviewCart([roti], [{ ...roti, isAvailable: true }]), null);
  assert.equal(
    reviewCart([roti], [{ ...roti, isAvailable: false }]).adjusted.length,
    0,
  );
  const change = reviewCart(
    [roti],
    [{ ...roti, price: 700, maxQuantity: 20, isAvailable: true }],
  );
  assert.equal(change.adjusted[0].price, 700);
  assert.match(cartProblem(change.adjusted, 50000), /20/);
});
test("checkout retries reuse the original pin and id despite GPS noise", () => {
  const prior = {
    checkoutId: "abc",
    items: [roti],
    deliveryLatitude: 23.17,
    deliveryLongitude: 80.02,
  };
  const next = { ...prior, checkoutId: "new", deliveryLatitude: 23.17001 };
  assert.equal(checkoutIntent(prior, next), prior);
  const session = createCheckoutSession();
  assert.equal(session.prepareOrder(prior), prior);
  assert.equal(session.prepareOrder(next), prior);
  session.reset();
  assert.equal(session.prepareOrder(next), next);
  assert.equal(createCheckoutSession().prepareOrder(prior), prior);
  assert.equal(
    checkoutIntent(prior, { ...next, expectedFeePaise: 200 }).checkoutId,
    "new",
  );
  assert.equal(checkoutIntent(prior, { ...next, items: [] }).checkoutId, "new");
});

test("a duplicate dish, mixed canteens and invalid units require review", () => {
  assert.ok(cartProblem([roti, roti], 50000));
  assert.ok(
    cartProblem([roti, { ...roti, id: "two", canteenId: "other" }], 50000),
  );
  for (const quantity of [0, -1, 1.5, NaN, Infinity]) {
    assert.ok(cartProblem([{ ...roti, quantity }], 50000));
  }
  assert.equal(
    cartProblem([{ ...roti, quantity: 100, maxQuantity: 100 }], 50000),
    null,
  );
});
