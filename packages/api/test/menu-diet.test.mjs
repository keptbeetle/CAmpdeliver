import assert from "node:assert/strict";
import test from "node:test";

import { feedMenu } from "../src/services/menu-diet.ts";

const veg = { diet: "veg", isAvailable: true };
const meat = { diet: "nonVeg", isAvailable: true };

test("Pure veg requires a nonempty, fully classified menu", () => {
  assert.equal(feedMenu([]).pureVeg, false);
  assert.equal(feedMenu([veg]).pureVeg, true);
  assert.equal(feedMenu([veg, meat]).pureVeg, false);
  assert.equal(
    feedMenu([veg, { diet: null, isAvailable: true }]).pureVeg,
    false,
  );
  assert.equal(feedMenu([{ ...veg, isAvailable: false }]).pureVeg, true);
});
test("Sold-out dishes affect classification but stay out of the feed", () => {
  for (const diet of ["nonVeg", null]) {
    assert.deepEqual(feedMenu([veg, { diet, isAvailable: false }]), {
      pureVeg: false,
      menuItems: [veg],
    });
  }
});
