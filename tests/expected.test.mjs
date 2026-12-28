// Expected fixed costs against made-up payments, and the suggestions read from a made-up archive.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { costsIn, costSuggestions } from "../../documents/lib/costs.mjs";
import { createStore as createArchive } from "../../documents/lib/db.mjs";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, toCsv } from "../lib/demo.mjs";
import { compare, dismissSuggestion, listExpected, openSuggestions, removeExpected, saveExpected, together } from "../lib/expected.mjs";
import { commit } from "../lib/importer.mjs";

const dir = mkdtempSync(join(tmpdir(), "expected-test-"));
const store = createStore(join(dir, "finance"));
const archive = createArchive(join(dir, "documents"));
after(() => { store.close(); archive.close(); rmSync(dir, { recursive: true, force: true }); });

const rows = [];
for (let m = 1; m <= 6; m++) rows.push({ account: DEMO_CURRENT, date: `2026-0${m}-01`, amount: -50000, code: "ei", name: "Voorbeeld Woningstichting", mandate: "TEST-HUUR", text: "Huur" });
const db = () => store.db("main");

test("compare: months, yearly terms, single payments and ends", () => {
  const e = { k: "x", cents: 1000, cadence: "month", fromDate: "", toDate: "" };
  const paid = [{ date: "2026-05-01", cents: 1000 }, { date: "2026-06-01", cents: 1100 }];
  assert.deepEqual(compare(e, paid, "2026-06-20"), { status: "differs", paid: 1100, diff: 100, date: "2026-06-01" });
  assert.equal(compare(e, paid, "2026-06-20", "2026-05-31").status, "matches");
  assert.equal(compare(e, paid, "2026-12-20").status, "unpaid");
  assert.equal(compare({ ...e, k: "" }, paid, "2026-06-20").status, "unlinked");
  assert.equal(compare({ ...e, toDate: "2026-01-31" }, paid, "2026-06-20", "2026-06-20").status, "ended");
  const terms = [{ date: "2026-02-28", cents: 5000 }, { date: "2026-03-31", cents: 5000 }];
  const year = { k: "x", cents: 10000, cadence: "year", fromDate: "2026-01-01", toDate: "" };
  assert.equal(compare(year, terms, "2026-04-15").status, "matches");
  assert.equal(compare(year, terms.slice(0, 1), "2026-03-15").status, "sofar");
  assert.equal(compare({ ...e, cadence: "once" }, paid, "2026-06-20").status, "matches");
});

test("save, compare with the bank export, change and delete", () => {
  commit(db(), Buffer.from(toCsv(rows)));
  const before = listExpected(db());
  assert.equal(before.rows.length, 0);
  const rent = before.missing.find((x) => x.merchant.includes("Woningstichting"));
  assert.ok(rent, "a fixed cost without an expected amount is listed");
  saveExpected(db(), { kind: "rent", payee: "Woningstichting", cents: 48000, cadence: "month", k: rent.k });
  const [row] = listExpected(db()).rows;
  assert.deepEqual([row.status, row.paid, row.diff, row.perMonth, row.fromDocument], ["differs", 50000, 2000, 48000, false]);
  saveExpected(db(), { id: row.id, kind: "rent", payee: "Woningstichting", cents: 50000, cadence: "month", k: rent.k });
  assert.equal(listExpected(db()).rows[0].status, "matches");
  removeExpected(db(), row.id);
  assert.equal(listExpected(db()).rows.length, 0);
  for (const bad of [{ cents: 0 }, { kind: "x" }, { payee: " " }, { from: "2026-13-01" }, { k: "nothing|Nobody" }])
    assert.throws(() => saveExpected(db(), { kind: "rent", payee: "A", cents: 100, cadence: "month", ...bad }), { status: 400 });
});

test("one debit for rent and service costs adds up, and a newer rent replaces the older one", () => {
  const e = (id, kind, cents, fromDate) => ({ id, kind, cents, fromDate, toDate: "", k: "x", cadence: "month" });
  const list = [e(1, "rent", 900, "2025-01-01"), e(2, "rent", 960, "2026-01-01"), e(3, "service", 15, "2026-01-01")];
  const now = together(list, "2026-06-01");
  assert.deepEqual([...now.replaced], [1]);
  assert.deepEqual([now.sumOf(list[1]), now.sumOf(list[2]), now.sumOf(list[0])], [975, 975, 0]);
  assert.deepEqual([...together(list, "2025-06-01").replaced], []);
});

const letter = (o) => ({ sha256: "a".repeat(64), title: "Brief", date: "2026-05-01", correspondent: "Voorbeeld Woningstichting", type: "letter", ...o });

test("what a letter states, and nothing from other documents", () => {
  const found = costsIn(letter({ text: "Huurverhoging. Met ingang van 1 juli 2026 is uw nieuwe huurprijs € 512,50 per maand.\nUw voorschot servicekosten: € 40,- per maand" }));
  assert.deepEqual(found.map((c) => [c.kind, c.cents, c.cadence, c.from]), [["rent", 51250, "month", "2026-07-01"], ["service", 4000, "month", "2026-07-01"]]);
  const levy = costsIn(letter({ text: "Aanslagbiljet gemeentelijke belastingen\nTotaal aanslagbedrag € 1.234,00" }));
  assert.deepEqual([levy[0].kind, levy[0].cents, levy[0].cadence], ["levy", 123400, "year"]);
  assert.equal(costsIn(letter({ text: "Polisblad verzekering. Premie per maand € 13,95" }))[0].cents, 1395);
  assert.equal(costsIn(letter({ text: "Uw nieuwe termijnbedrag voor stroom en gas is € 145,00" }))[0].kind, "energy");
  assert.deepEqual(costsIn(letter({ text: "De huurprijs blijft gelijk." })), []);
  assert.deepEqual(costsIn(letter({ type: "payslip", text: "huurprijs € 1,00" })), []);
});

test("suggestions come from the archive, link to a fixed cost and are offered once", () => {
  archive.db("main").db.prepare("INSERT INTO doc(sha256, ext, bytes, title, date, correspondent, category, subcategory, type, text, addedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run("b".repeat(64), "pdf", 1, "Huurbrief", "2026-05-01", "Voorbeeld Woningstichting", "housing", "rent", "letter", "Nieuwe huurprijs € 500,00 per maand", "2026-05-01");
  const found = costSuggestions(join(dir, "documents"), "main");
  assert.equal(found.length, 1);
  assert.deepEqual(costSuggestions(join(dir, "documents"), "nobody"), []);
  const [s] = openSuggestions(db(), found);
  assert.ok(s.k.includes("Woningstichting"));
  saveExpected(db(), { ...s, key: s.key }, s);
  assert.equal(openSuggestions(db(), found).length, 0);
  const row = listExpected(db()).rows[0];
  assert.deepEqual([row.fromDocument, row.docTitle, row.status], [true, "Huurbrief", "matches"]);
  removeExpected(db(), row.id);
  dismissSuggestion(db(), s.key);
  assert.equal(openSuggestions(db(), found).length, 0);
});
