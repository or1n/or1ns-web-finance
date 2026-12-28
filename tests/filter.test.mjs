import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS } from "../js/categories.mjs";
import { whereSql } from "../lib/query.mjs";

test("several category groups match any of them; unknown ones are ignored", () => {
  const [a, b] = GROUPS;
  const out = whereSql({ groups: [a.id, b.id, "x'; DROP TABLE tx"] });
  assert.equal(out.values.length, a.list.length + b.list.length);
  assert.match(out.where, /category IN/);
  assert.equal(whereSql({ groups: ["nope"] }).where, "");
});
