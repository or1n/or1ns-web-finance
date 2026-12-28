// What is paid per category and sub-category and what to set aside each month, against made-up payments.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { costsIn } from "../../documents/lib/costs.mjs";
import { budget, subOf } from "../lib/budget.mjs";
import { findMerchant } from "../lib/classify.mjs";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, demoCostCsv, demoCsv, toCsv } from "../lib/demo.mjs";
import { saveExpected } from "../lib/expected.mjs";
import { commit } from "../lib/importer.mjs";

const dir = mkdtempSync(join(tmpdir(), "budget-test-"));
const store = createStore(dir);
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

const rows = [];
const add = (date, amount, name, text, code = "bc", mandate = "") => rows.push({ account: DEMO_CURRENT, date, amount, code, name, text, mandate });
for (let m = 1; m <= 12; m++) {
  const mm = String(m).padStart(2, "0");
  add(`2026-${mm}-05`, -12000, "Zilveren Kruis", "Zorgpremie", "ei", "TEST-ZORG");
  add(`2026-${mm}-10`, -900, "Parkeren Voorbeeldstad", "Parkeren");
}
add("2026-03-14", -36000, "Autobedrijf Voorbeeld", "Onderhoud en APK");
add("2026-11-20", -24000, "Autobedrijf Voorbeeld", "Reparatie");
add("2026-12-02", -4000, "Zilveren Kruis", "Nota eigen risico");
const db = () => store.db("main");
commit(db(), Buffer.from(toCsv(rows), "utf8"));

test("sub-categories come from the payee and description", () => {
  const sub = (category, merchant, description = "") => subOf(category, { merchant, description });
  assert.equal(sub("car", "Autobedrijf Voorbeeld"), "garage");
  assert.equal(sub("car", "Stadhuisgarage"), "parking");
  assert.equal(sub("car", "Q-Park Centrum"), "parking");
  assert.equal(sub("insurance", "Zilveren Kruis", "Zorgpremie"), "health");
  assert.equal(sub("insurance", "Zilveren Kruis", "Nota eigen risico"), "ownRisk");
  assert.equal(sub("insurance", "Voorbeeld Autoverzekering"), "car");
  assert.equal(sub("taxes", "Belastingdienst", "Motorrijtuigenbelasting"), "road");
  assert.equal(sub("taxes", "Gemeente Voorbeeld", "Aanslag"), "municipal");
  assert.equal(sub("fuel", "Shell"), "other");
});

const find = (d, category, sub) => d.groups.find((g) => g.category === category)?.subs.find((s) => s.sub === sub);

test("paid per month and yearly costs spread over the months", () => {
  const d = budget(db());
  assert.equal(d.months.length, 12);
  assert.equal(d.months[0], "2026-01");
  const garage = find(d, "car", "garage");
  assert.equal(garage.total, 60000);
  assert.equal(garage.values[2], 36000);
  assert.equal(garage.setAside, 5000);   // 600 euro a year is 50 a month
  assert.equal(garage.basis, "average");
  const premium = find(d, "insurance", "health");
  assert.equal(premium.total, 144000);
  assert.equal(premium.setAside, 12000);
  assert.equal(premium.basis, "contract");
  assert.equal(d.totalPaid, d.groups.reduce((t, g) => t + g.total, 0));
  assert.equal(d.totalSetAside, d.groups.reduce((t, g) => t + g.setAside, 0));
});

test("an expected yearly cost is spread over twelve months, a single one over the months left", () => {
  saveExpected(db(), { kind: "levy", payee: "Gemeente Voorbeeld", cents: 48000, cadence: "year", from: "2026-01-01", to: "", k: "" });
  saveExpected(db(), { kind: "deductible", payee: "Zorgverzekeraar Voorbeeld", cents: 38500, cadence: "year", from: "", to: "", k: "" });
  saveExpected(db(), { kind: "other", payee: "Grote beurt", cents: 60000, cadence: "once", from: "2027-06-15", to: "", k: "" });
  const d = budget(db());
  assert.equal(find(d, "taxes", "municipal").setAside, 4000);
  assert.equal(find(d, "insurance", "ownRisk").setAside, 3208);   // the expected eigen risico replaces the average
  assert.equal(find(d, "otherSpending", "other").setAside, 10000);   // six months to go from December 2026
  assert.equal(find(d, "taxes", "municipal").basis, "expected");
});

test("no data gives nothing", () => {
  const d = budget(store.db("empty"));
  assert.deepEqual(d.groups, []);
  assert.equal(d.totalSetAside, 0);
});

test("the example profile shows the garage and road tax", () => {
  const demo = store.db("jane-doe");
  commit(demo, demoCsv());
  assert.equal(commit(demo, demoCostCsv()).added, 13);
  assert.equal(commit(demo, demoCostCsv()).added, 0);
  const d = budget(demo);
  assert.ok(find(d, "car", "garage").setAside > 0);
  assert.ok(find(d, "taxes", "road").setAside > 0);
  assert.ok(find(d, "insurance", "ownRisk").total > 0);
});

test("a health insurer's statement gives the premium and the deductible; a garage is a car cost", () => {
  const doc = { sha256: "a", title: "Polisblad zorgverzekering 2026", date: "2025-12-01", correspondent: "Voorbeeld Zorgverzekeraar", type: "letter",
    text: "Uw basisverzekering\nPremie per maand € 138,25\nVerplicht eigen risico € 385,00 per jaar" };
  assert.deepEqual(costsIn(doc).map((c) => [c.kind, c.cents, c.cadence]), [["insurance", 13825, "month"], ["deductible", 38500, "year"]]);
  assert.equal(findMerchant("Autobedrijf Voorbeeld")?.category, "car");
});

test("only the calendar year of the newest payment counts", () => {
  const two = store.db("two-years");
  const old = [{ account: DEMO_CURRENT, date: "2025-05-10", amount: -90000, code: "bc", name: "Autobedrijf Voorbeeld", text: "Reparatie", mandate: "" },
    { account: DEMO_CURRENT, date: "2026-06-10", amount: -12000, code: "bc", name: "Autobedrijf Voorbeeld", text: "Onderhoud", mandate: "" },
    { account: DEMO_CURRENT, date: "2026-12-20", amount: -1200, code: "bc", name: "Parkeren Voorbeeldstad", text: "Parkeren", mandate: "" }];
  commit(two, Buffer.from(toCsv(old), "utf8"));
  const d = budget(two), garage = find(d, "car", "garage");
  assert.equal(d.months[0], "2026-01");
  assert.equal(d.averageMonths, 12);
  assert.equal(garage.total, 12000);
  assert.equal(garage.setAside, 1000);   // the 2025 repair does not count
});
