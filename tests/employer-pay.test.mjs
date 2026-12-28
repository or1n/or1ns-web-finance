// Pay from the employer: salary against claims, matching claims to expenses, linking and totals. Synthetic rows only.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, demoCsv, demoEmployerCsv, toCsv } from "../lib/demo.mjs";
import { amountOf, findSums, isEmployer, regularPay, suggestFor } from "../lib/employer-match.mjs";
import { linkExpenses, linkSure, list, mark, search } from "../lib/employer-pay.mjs";
import { commit, undoImport, upgrade } from "../lib/importer.mjs";
import { unlink } from "../lib/paybacks.mjs";
import { list as transactions } from "../lib/query.mjs";
import { overview } from "../lib/reports.mjs";

const dir = mkdtempSync(join(tmpdir(), "finance-def-"));
const store = createStore(dir, upgrade);
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

const pay = (date, amount, text = "", code = "cb") => ({ account: DEMO_CURRENT, date, amount, code, name: "Voorbeeld Organisatie", text });
const out = (date, amount, name) => ({ account: DEMO_CURRENT, date, amount: -amount, code: "bc", name });
const csv = (...rows) => Buffer.from(toCsv(rows));
const id = (db, amount) => Number(db.prepare("SELECT id FROM tx WHERE amount = ? ORDER BY date").get(amount).id);
const e = (n, date, cents, category = "transport") => ({ id: n, date, cents, category });

test("only the payer's name makes it the employer", () => {
  assert.ok(isEmployer({ name: "VOORBEELD ORGANISATIE", ultimateName: "" }));
  assert.ok(!isEmployer({ name: "J. Fictief", ultimateName: "", description: "Voorbeeld Organisatie" }));
});

test("the monthly salary is told apart from claims, also in a month with a bigger claim and after a raise", () => {
  const rows = [
    ...[1, 2, 3, 4].map((m) => ({ id: m, date: `2026-0${m}-24`, amount: 250000, text: "" })),
    { id: 5, date: "2026-03-10", amount: 4735, text: "" },
    { id: 6, date: "2026-04-10", amount: 240000, text: "Declaratie verhuizing" },
    { id: 7, date: "2026-05-24", amount: 265000, text: "" },
    { id: 8, date: "2026-05-24", amount: 90000, text: "Vakantiegeld" },
  ];
  const regular = regularPay(rows);
  assert.deepEqual([...regular].sort((a, b) => a - b), [1, 2, 3, 4, 8]);
  assert.ok(regularPay(rows.filter((r) => r.id !== 8)).has(7));
});

test("exact amount first, then sums; certain only when nothing else fits", () => {
  const payment = { date: "2026-03-20", open: 4735 };
  const one = suggestFor(payment, [e(1, "2026-03-06", 4735), e(2, "2026-03-07", 2000), e(3, "2026-03-08", 2735)]);
  assert.deepEqual([one.options.length, one.options[0].parts[0].id, one.sure], [1, 1, true]);
  assert.equal(suggestFor(payment, [e(1, "2026-03-06", 4735), e(2, "2026-03-07", 4735)]).sure, false);
  assert.equal(suggestFor(payment, [e(1, "2026-03-06", 4735)], { rivals: 1 }).sure, false);
  assert.equal(suggestFor({ date: "2026-03-20", open: 5000 }, [e(1, "2026-03-06", 5000)]).sure, false, "a round amount fits by chance");
  assert.equal(suggestFor(payment, [e(1, "2025-09-01", 4735)]).options.length, 0, "too long before");
  const sum = suggestFor(payment, [e(2, "2026-03-07", 2000), e(3, "2026-03-08", 2735), e(4, "2026-03-08", 100)]);
  assert.deepEqual([sum.options[0].parts.map((p) => p.id).sort(), sum.options[0].reasons[0], sum.sure], [[2, 3], "sum", false]);
  assert.equal(findSums(1000, [e(1, "2026-01-01", 200), e(2, "2026-01-01", 200), e(3, "2026-01-01", 200), e(4, "2026-01-01", 200), e(5, "2026-01-01", 200)]).length, 0, "five parts are too many");
  assert.deepEqual([amountOf("47,35"), amountOf("€ 47.3"), amountOf("47"), amountOf("shop 47")], [4735, 4730, 4700, null]);
});

test("a linked claim and its expenses leave income and spending; unlink and real income put it back", () => {
  const db = store.db("links");
  const rows = csv(out("2026-03-04", 4735, "NS Fictie"), out("2026-03-05", 2000, "Winkel A"), out("2026-03-06", 1500, "Winkel B"),
    pay("2026-03-18", 4735, "Declaratie"), pay("2026-03-19", 3500, "Declaratie"), pay("2026-03-20", 900, "Declaratie"), pay("2026-03-24", 250000, "Salaris", "sb"));
  commit(db, rows);
  const totals = () => { const o = overview(db, {}); return [o.income, o.spending]; };
  assert.deepEqual(totals(), [259135, 8235]);
  assert.deepEqual([list(db).counts.open.n, list(db).counts.salary.n], [3, 1]);
  assert.equal(linkSure(db).linked, 1);
  assert.deepEqual(totals(), [254400, 3500]);
  const sum = list(db).items.find((p) => p.amount === 3500);
  assert.equal(sum.options[0].parts.length, 2);
  assert.equal(linkExpenses(db, { inId: sum.id, outIds: sum.options[0].parts.map((p) => p.id), confidence: 68 }).cents, 3500);
  assert.deepEqual(totals(), [250900, 0]);
  assert.equal(transactions(db, {}).income, 250900);
  unlink(db, { inId: id(db, 4735), outId: id(db, -4735) });
  assert.deepEqual(totals(), [255635, 4735]);
  assert.equal(linkSure(db).linked, 0, "what was unlinked is not linked again by itself");
  const nine = id(db, 900);
  mark(db, { id: nine, state: "real" });
  assert.equal(list(db, { status: "real" }).items[0].id, nine);
  assert.deepEqual(totals(), [255635, 4735], "real income stays income");
  mark(db, { id: nine, state: "" });
  assert.equal(list(db, { status: "real" }).total, 0);
  mark(db, { id: id(db, 250000), state: "irregular" });
  assert.equal(list(db).counts.salary.n, 0);
  assert.throws(() => mark(db, { id: id(db, -2000), state: "real" }), /employer/);
  assert.throws(() => linkExpenses(db, { inId: nine, outIds: [nine] }), /expense/);
  assert.deepEqual(search(db, { q: "47,35" }).items.map((x) => x.cents), [4735]);
  assert.deepEqual(search(db, { q: "winkel" }).total, 0, "used up expenses are not offered");
});

test("links and marks survive undo and a new import", () => {
  const db = store.db("again");
  const rows = csv(out("2026-03-04", 4735, "NS Fictie"), pay("2026-03-18", 4735), pay("2026-03-19", 900));
  commit(db, rows);
  linkSure(db);
  mark(db, { id: id(db, 900), state: "real" });
  undoImport(db, 1);
  commit(db, rows);
  assert.deepEqual([list(db).counts.linked.n, list(db).counts.real.n], [1, 1]);
});

test("the example profile has each case, and adding the examples twice adds nothing", () => {
  const db = store.db("demo");
  commit(db, demoCsv());
  assert.equal(commit(db, demoEmployerCsv()).added, 15);
  assert.equal(commit(db, demoEmployerCsv()).added, 0);
  const d = list(db);
  assert.deepEqual([d.counts.salary.n, d.counts.open.n], [6, 4]);
  assert.deepEqual(d.items.map((p) => [p.amount, p.options[0]?.parts.length ?? 0, p.sure]), [[1295, 1, false], [4541, 2, false], [4735, 1, true], [61315, 0, false]]);
});

test("what was linked before lifts a suggestion, what was refused lowers it and is never sure", () => {
  const payment = { date: "2026-03-20", open: 4321, text: "DECL" };
  const cost = (id, mkey) => ({ id, date: "2026-03-10", cents: 4321, category: "other", mkey });
  const habits = { paid: new Map([["card|b", 2]]), kinds: new Set(), refused: new Map([["card|a", 1]]) };
  const two = suggestFor(payment, [cost(1, "card|a"), cost(2, "card|b")], { habits });
  assert.deepEqual(two.options.map((o) => o.parts[0].id), [2, 1]);
  assert.ok(two.options[0].reasons.includes("before") && two.options[1].reasons.includes("refused"));
  assert.equal(suggestFor(payment, [cost(3, "card|c")]).sure, true);
  assert.equal(suggestFor(payment, [cost(1, "card|a")], { habits }).sure, false);
});
