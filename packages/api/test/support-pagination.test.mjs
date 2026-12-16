import assert from "node:assert/strict";
import test from "node:test";

import { supportPage } from "../src/services/support-pagination.ts";

test("support pagination accepts tRPC's initial request and older clients", () => {
  for (const input of [
    {},
    { direction: "forward" },
    { cursor: null, direction: "forward" },
    { direction: "backward" },
  ]) {
    assert.deepEqual(supportPage.parse(input), input);
  }
});
test("support pagination rejects invalid cursors, directions and unknown fields", () => {
  for (const input of [
    { cursor: "invalid" },
    { direction: "invalid" },
    { studentId: "someone" },
  ]) {
    assert.equal(supportPage.safeParse(input).success, false);
  }
});
