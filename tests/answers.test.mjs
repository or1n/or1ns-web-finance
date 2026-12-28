// Rules read from rules.json: money for a goal of your own, what the employer pays, money kept on hand, years without an
// annual statement, and employer money paid in advance. All data here is made up.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { budget } from "../lib/budget.mjs";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, toCsv } from "../lib/demo.mjs";
import { claimDates, suggestFor } from "../lib/employer-match.mjs";
import { commit } from "../lib/importer.mjs";
import { makeOwn, useOwn } from "../lib/own.mjs";
import { looksLikePayback } from "../lib/paybacks.mjs";
import { addByHand, list, yearTotals } from "../lib/payslips.mjs";

const dir = mkdtempSync(join(tmpdir(), "answers-test-"));
const store = createStore(dir);
after(() => { useOwn(makeOwn()); store.close(); rmSync(dir, { recursive: true, force: true }); });

test("money for a goal of your own is never a payback", () => {
  const row = { amount: 1000, kind: "income", code: "cb", category: "otherIncome", rule: "incoming", name: "J. Voorbeeld", description: "Tikkie ID 001, Voor de verre school" };
  useOwn(makeOwn());
  assert.equal(looksLikePayback(row), true);
  useOwn(makeOwn({ ownGoalWords: "verre school" }));
  assert.equal(looksLikePayback(row), false);
  assert.equal(looksLikePayback({ ...row, description: "Tikkie ID 002, pizza" }), true);
});

test("set aside: nothing for what the employer pays, fuel evenly, whole bills on hand", () => {
  const rows = [];
  const add = (date, amount, name, text, code = "bc", mandate = "") => rows.push({ account: DEMO_CURRENT, date, amount, code, name, text, mandate });
  for (let m = 1; m <= 12; m++) add(`2026-${String(m).padStart(2, "0")}-05`, -12000, "Zilveren Kruis", "Zorgpremie", "ei", "TEST-ZORG");
  add("2026-02-10", -9000, "Shell", "Tanken");
  add("2026-07-10", -3000, "Esso", "Tanken");
  add("2026-12-20", -6000, "Shell", "Tanken");
  add("2026-03-14", -36000, "Autobedrijf Voorbeeld", "Onderhoud en APK");
  add("2026-09-01", -150000, "Voorbeeld College", "collegegeld");
  const db = store.db("main");
  commit(db, Buffer.from(toCsv(rows), "utf8"));
  const find = (d, category, sub) => d.groups.find((g) => g.category === category)?.subs.find((s) => s.sub === sub);

  useOwn(makeOwn({ merchants: [["education", "voorbeeld college"]], employerPays: ["education"] }));
  db.prepare("UPDATE tx SET category = 'education' WHERE description LIKE '%collegegeld%'").run();
  const d = budget(db);
  const school = find(d, "education", "other");
  assert.equal(school.total, 150000);
  assert.equal(school.setAside, 0);
  assert.equal(school.basis, "employer");
  const fuel = find(d, "fuel", "other");
  assert.equal(fuel.setAside, 1500);   // 180 euro in the year is 15 every month
  assert.equal(fuel.onHand, 0);
  const premium = find(d, "insurance", "health");
  assert.equal(premium.onHand, 24000);   // one premium and one month extra
  const garage = find(d, "car", "garage");
  assert.equal(garage.onHand, 36000 + 3000);
  assert.equal(d.totalOnHand, 24000 + 39000);
});

test("a chosen employer has no annual total to wait for from a chosen year on", () => {
  const slip = (period) => ({ period, payDate: `${period}-20`, employer: "Voorbeeld Fonds", gross: 100, taxable: 100, taxWithheld: 10, net: 90, pension: 0, travel: 0, cum: { taxable: 100, tax: 10 } });
  useOwn(makeOwn({ noYearStatement: [{ employer: "voorbeeld fonds", from: 2026 }] }));
  const [now, before] = yearTotals([slip("2025-05"), slip("2026-05")]);
  assert.equal(now.noStatement, true);
  assert.equal(now.printedTaxable, null);
  assert.equal(before.noStatement, undefined);
  assert.equal(before.printedTaxable, 100);
});

test("a yearly correction is added by hand, once", () => {
  const db = store.db("hand"), one = { employer: "Voorbeeld Fonds", period: "2026-09", gross: 5000, taxWithheld: 900, net: 4100 };
  addByHand(db, one);
  assert.throws(() => addByHand(db, one), /already there/);
  assert.throws(() => addByHand(db, { ...one, period: "2026-13" }), /Bad value/);
  assert.deepEqual(list(db).items.map((i) => [i.employer, i.taxable, i.net]), [["Voorbeeld Fonds", 5000, 4100]]);
});

const e = (id, date, cents) => ({ id, date, cents, category: "education" });
const claim = (date, text) => ({ date, open: 156090, text });

test("claim dates are read from the description", () => {
  assert.deepEqual(claimDates("000 DECL. OVERIGE 13/04/26 en 01/07/2025"), ["2026-04-13", "2025-07-01"]);
  assert.deepEqual(claimDates("kenmerk 12/34/56"), []);
});

test("money paid in advance finds its cost by the claim date, one payment to one cost", () => {
  const costs = [e(1, "2026-04-14", 156090), e(2, "2026-09-01", 156090)];
  const first = claim("2026-01-21", "DECL. 13/04/26"), second = claim("2026-02-18", "DECL. 31/08/26");
  const one = suggestFor(first, costs, { others: [second] });
  assert.deepEqual([one.sure, one.options.length, one.options[0].parts[0].id], [true, 1, 1]);
  const two = suggestFor(second, costs, { others: [first] });
  assert.deepEqual([two.sure, two.options[0].parts[0].id], [true, 2]);
});

test("advance money without a clear cost is offered but never sure", () => {
  const costs = [e(1, "2026-04-14", 156090)];
  assert.equal(suggestFor(claim("2026-01-21", "DECL."), costs).sure, false);
  assert.equal(suggestFor(claim("2026-01-21", "DECL."), costs).options.length, 1);
  assert.equal(suggestFor(claim("2026-01-21", "DECL. 13/04/26"), costs, { others: [claim("2026-01-22", "DECL. 13/04/26")] }).sure, false, "two payments claim it");
  assert.equal(suggestFor(claim("2025-09-01", "DECL. 13/04/26"), costs).options.length, 0, "more than 200 days before the cost");
  assert.equal(suggestFor(claim("2026-04-20", "DECL. 01/12/25"), costs).sure, false, "the claim date names another cost");
});
