// Paybacks, shared costs, group buys and what counts as a fixed cost. Synthetic rows only.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, toCsv } from "../lib/demo.mjs";
import { fixedCosts } from "../lib/fixed.mjs";
import { commit, undoImport, upgrade } from "../lib/importer.mjs";
import { setLookup } from "../lib/lookup.mjs";
import { equalShare } from "../lib/match.mjs";
import { deleteShare, forTx, link, owed, reject, saveRule, saveShare, setExpected, suggestPage, unlink } from "../lib/paybacks.mjs";
import { list } from "../lib/query.mjs";
import { markFixed, overview, recurring } from "../lib/reports.mjs";

const dir = mkdtempSync(join(tmpdir(), "finance-pay-"));
const store = createStore(dir, upgrade);
after(() => { store.close(); setLookup([]); rmSync(dir, { recursive: true, force: true }); });
const out = (date, amount, name, o = {}) => ({ account: DEMO_CURRENT, date, amount: -amount, code: "bc", name, ...o });
const back = (date, amount, name, text = "", o = {}) => ({ account: DEMO_CURRENT, date, amount, code: "cb", name: `${name} via Tikkie`, text, counter: "NL00TEST0000000001", ...o });
const csv = (...rows) => Buffer.from(toCsv(rows));
const id = (db, where) => Number(db.prepare("SELECT id FROM tx WHERE search LIKE ?").get(`%${where}%`).id);

test("equal shares are recognised, other amounts are not", () => {
  assert.deepEqual([equalShare(750, 3000), equalShare(1000, 2999), equalShare(3000, 3000), equalShare(1100, 3000)], [4, 3, 1, 0]);
});

test("a payback is suggested, linked for part of an expense, never over-allocated, and lowers the net cost", () => {
  const db = store.db("one");
  commit(db, csv(out("2026-03-04", 3000, "Kipwinkel Fictie", { text: "lunch" }), back("2026-03-04", 1000, "Aart", "kip"), back("2026-03-05", 1000, "Bo", "kip")));
  const s = suggestPage(db);
  assert.equal(s.total, 2);
  assert.ok(s.items[0].options[0].score >= 55);
  const expense = id(db, "kipwinkel"), aart = id(db, "aart"), bo = id(db, "bo via");
  assert.equal(link(db, { inId: aart, outId: expense }).cents, 1000);
  assert.throws(() => link(db, { inId: aart, outId: expense, cents: 1001 }), /more than/);
  setExpected(db, { id: expense, cents: 2000 });
  assert.equal(owed(db).total, 1000);
  const o = overview(db, {});
  // the other request is money back too: it lowers spending, and neither counts as income
  assert.deepEqual([o.income, o.spending, o.paidBack], [0, 1000, 1000]);
  assert.deepEqual([list(db, {}).paidBack, list(db, {}).spent], [1000, -2000]);
  unlink(db, { inId: aart, outId: expense });
  assert.equal(forTx(db, { id: expense }).linked.length, 0);
  // the rejected pair is not suggested again
  assert.deepEqual(suggestPage(db).items.map((x) => x.in.id), [bo]);
  reject(db, { inId: bo });
  assert.equal(suggestPage(db).total, 0);
});

test("a group buy rule links what comes after the purchase, and links survive undo and a new import", () => {
  const db = store.db("group");
  const bought = [out("2026-04-01", 4000, "Kipwinkel Fictie"), out("2026-04-08", 4000, "Kipwinkel Fictie")];
  // a later export holds the earlier rows too, with the same numbers
  const first = csv(...bought), second = csv(...bought, back("2026-04-09", 800, "Cas", "kip"), back("2026-04-10", 900, "Dee", "concert"));
  commit(db, first);
  const rule = saveRule(db, { outId: id(db, "kipwinkel"), weekday: 3, words: "kip", days: 3, auto: true });
  assert.equal(rule.linked, 0);
  assert.equal(commit(db, second).linked, 1);
  const newest = Number(db.prepare("SELECT max(id) AS i FROM tx WHERE amount < 0").get().i);
  assert.equal(forTx(db, { id: newest }).linked.length, 1);
  const import2 = Number(db.prepare("SELECT max(id) AS i FROM imports").get().i);
  undoImport(db, import2);
  assert.equal(overview(db, {}).paidBack, 0);
  commit(db, second);
  assert.equal(overview(db, {}).paidBack, 800);
});

test("a shared subscription matches each month and shows who still owes", () => {
  const db = store.db("share");
  const months = ["01", "02", "03"];
  commit(db, csv(
    ...months.map((m) => out(`2026-${m}-05`, 1800, "Streamdienst Fictie", { code: "ei" })),
    ...months.map((m) => back(`2026-${m}-07`, 600, "Eva", "abonnement")),
    back("2026-01-09", 600, "Finn", "abonnement"),
  ));
  const made = saveShare(db, { outId: id(db, "streamdienst"), since: "2026-01-01", people: [{ name: "Eva", cents: 600 }, { name: "Finn", cents: 600 }] });
  assert.equal(made.linked, 4);
  const s = owed(db).shares[0];
  assert.deepEqual(s.owed.map((o) => o.cents), [0, 1200]);
  assert.equal(overview(db, {}).spending, 3 * 1800 - 2400);
  deleteShare(db, { id: s.id });
  assert.equal(owed(db).shares.length, 0);
});

test("only real repetition is a fixed cost, and the owner can say otherwise", () => {
  setLookup([{ match: "polis", amount: 300, name: "Reis", category: "insurance", note: "Travel" }, { match: "polis", amount: 1000, name: "Inboedel", category: "insurance" }]);
  const db = store.db("fixed");
  const months = ["01", "02", "03", "04", "05"];
  commit(db, csv(
    out("2026-02-01", 2000, "Tankstation Fictie"), out("2026-02-03", 2000, "Tankstation Fictie"),
    out("2026-03-01", 1800, "R Fictief betaalverzoek"), out("2025-03-01", 1800, "R Fictief betaalverzoek"),
    ...months.map((m, i) => out(`2026-${m}-02`, i < 2 ? 400 : 1000, "Belmaatschappij", { code: "ei", text: "abonnement" })),
    ...months.map((m) => out(`2026-${m}-03`, 300, "Polis BV", { code: "ei" })),
    ...months.map((m) => out(`2026-${m}-03`, 1000, "Polis BV", { code: "ei" })),
  ));
  const names = () => recurring(db, {}).items.map((r) => r.merchant).sort();
  assert.deepEqual(names(), ["Belmaatschappij", "Inboedel", "Reis"]);
  const reis = recurring(db, {}).items.find((r) => r.merchant === "Reis");
  assert.equal(reis.note, "Travel");
  markFixed(db, { k: reis.k, note: "Holiday cover" });
  markFixed(db, { k: reis.k, state: "no" });
  assert.deepEqual(names(), ["Belmaatschappij", "Inboedel"]);
  assert.equal(recurring(db, {}).hidden.length, 1);
  assert.equal(fixedCosts(db, {}).merchants.length, 2);
  markFixed(db, { k: reis.k, state: "cancelled" });
  const after = recurring(db, {}).items.find((r) => r.merchant === "Reis");
  assert.deepEqual([after.active, after.note], [false, "Holiday cover"]);
});
