// Periods, subscriptions, own accounts, government money, looked-up names and the upgrade of an older database. Synthetic rows only.

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, demoCsv, toCsv } from "../lib/demo.mjs";
import { fixedCosts, monthsBetween } from "../lib/fixed.mjs";
import { commit, upgrade } from "../lib/importer.mjs";
import { setLookup } from "../lib/lookup.mjs";
import { categorise, detail, list, review, setOwnAccount, setSubscription } from "../lib/query.mjs";
import { recurring } from "../lib/reports.mjs";

const dir = mkdtempSync(join(tmpdir(), "finance-feat-"));
const store = createStore(dir, upgrade);
after(() => { store.close(); setLookup([]); rmSync(dir, { recursive: true, force: true }); });
const row = (o) => ({ account: DEMO_CURRENT, date: "2026-01-05", amount: -1000, code: "bc", name: "Winkeltje Fictie", ...o });
const csv = (...rows) => Buffer.from(toCsv(rows));

test("money moved to an account marked as yours is neither income nor spending", () => {
  const db = store.db("own");
  commit(db, csv(row({ code: "bg", counter: "NL00TEST0000000077", name: "J", amount: -5000 }), row({ date: "2026-01-06" })));
  assert.equal(list(db, {}).spent, -6000);
  setOwnAccount(db, "NL00 TEST 0000 0000 77", true);
  const out = list(db, {});
  assert.deepEqual([out.spent, out.moved, out.income], [-1000, 5000, 0]);
  setOwnAccount(db, "NL00TEST0000000077", false);
  assert.equal(list(db, {}).moved, 0);
});

test("allowances and tax refunds are government support; a subscription is marked and can be changed", () => {
  const db = store.db("gov");
  commit(db, csv(row({ name: "Belastingdienst", amount: 9000, code: "cb", text: "Zorgtoeslag" }), row({ date: "2026-01-07", name: "Netflix", code: "ei" })));
  assert.equal(list(db, { category: "government" }).total, 1);
  assert.equal(list(db, { sub: true }).total, 1);
  const shop = list(db, { category: "group:income" }).rows[0];
  setSubscription(db, { id: shop.id, sub: true, remember: false });
  assert.equal(list(db, { sub: true }).total, 2);
  setSubscription(db, { id: shop.id, sub: false, remember: true });
  commit(db, csv(row({ name: "Belastingdienst", amount: 9000, code: "cb", text: "Zorgtoeslag" }), row({ date: "2026-01-07", name: "Netflix", code: "ei" }), row({ date: "2026-02-07", name: "Netflix", code: "ei" })));
  assert.equal(list(db, { sub: true }).total, 2);
});

test("a looked-up business name gives the readable name and category", () => {
  setLookup([{ match: "fictiebar", name: "Fictie (cafe)", category: "eatingOut" }, { match: "x", category: "nope" }]);
  const db = store.db("look");
  commit(db, csv(row({ name: "Fictiebar HARDERSTAD" })));
  const r = detail(db, 1);
  assert.deepEqual([r.merchant, r.category, r.rule], ["Fictie (cafe)", "eatingOut", "lookup"]);
  setLookup([]);
});

test("a lookup reads past shop numbers and a payment middleman", () => {
  setLookup([{ match: "fictiebar", name: "Fictie (cafe)", category: "eatingOut" }, { match: "verzonnenspel", name: "Verzonnen spel", category: "games" }]);
  const db = store.db("look2");
  commit(db, csv(row({ name: "Fictiebar50791" }), row({ name: "Stichting Mollie Payments", text: "Bestelling verzonnenspel" })));
  assert.deepEqual([detail(db, 1).category, detail(db, 2).category], ["eatingOut", "games"]);
  setLookup([]);
});

test("recurring, fixed costs and review follow the chosen period", () => {
  const db = store.db("main");
  commit(db, demoCsv());
  const all = recurring(db, {}), some = recurring(db, { from: "2026-06-01", to: "2026-06-30" });
  assert.ok(some.items.length && some.items.every((r) => r.times >= 1 && r.paid > 0));
  assert.ok(some.paid < all.paid);
  const fixed = fixedCosts(db, { from: "2026-04-01", to: "2026-06-30" });
  assert.deepEqual(fixed.columns, ["2026-04", "2026-05", "2026-06"]);
  assert.equal(fixed.months, 3);
  assert.equal(fixed.total, fixed.merchants.reduce((s, m) => s + m.total, 0));
  assert.equal(review(db, { filter: { from: "2030-01-01" } }).total, 0);
  assert.ok(review(db).total > 0);
  assert.equal(monthsBetween("2025-11", "2026-02").length, 4);
});

test("an older database gets the new columns and is sorted again, keeping what was set by hand", () => {
  const db = store.db("old");
  commit(db, csv(row({}), row({ date: "2026-01-08", name: "Albert Heijn" })));
  categorise(db, { id: 1, category: "gifts", remember: false });
  store.close();
  const raw = new DatabaseSync(store.fileOf("old"));
  raw.exec("ALTER TABLE tx DROP COLUMN sub; ALTER TABLE tx DROP COLUMN subManual; DELETE FROM meta; UPDATE tx SET category = 'uncategorised' WHERE manual = 0");
  raw.close();
  const again = store.db("old");
  assert.deepEqual(list(again, {}, { sort: "date", dir: 1 }).rows.map((r) => r.category), ["gifts", "groceries"]);
  assert.equal(readdirSync(join(dir, "profiles", "old", "backups")).length, 1);
});
