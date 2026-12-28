import assert from "node:assert/strict";
import test from "node:test";
import { priceSteps } from "../lib/fixed.mjs";

test("a new price that stays is one change; a single odd bill is none", () => {
  const p = (date, amount) => ({ date, amount });
  assert.deepEqual(priceSteps([p("1", 1000), p("2", 1000), p("3", 1900), p("4", 1000), p("5", 1200), p("6", 1200)]), [{ date: "5", from: 1000, to: 1200 }]);
  assert.deepEqual(priceSteps([p("1", 1000), p("2", 1100)]), [{ date: "2", from: 1000, to: 1100 }]);
  assert.deepEqual(priceSteps([]), []);
});
