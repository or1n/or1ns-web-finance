// Money fronted for others: not a cost, not income, with what is open per person. Made-up rows only.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, toCsv } from "../lib/demo.mjs";
import { assign, incoming, people, personGuess, repaidByHand, setFronted, unassign } from "../lib/fronted.mjs";
import { commit, upgrade } from "../lib/importer.mjs";
import { categorise } from "../lib/query.mjs";
import { owed, saveShare } from "../lib/paybacks.mjs";
import { overview } from "../lib/reports.mjs";

const dir = mkdtempSync(join(tmpdir(), "finance-front-"));
const store = createStore(dir, upgrade);
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

const row = (date, amount, name, text = "", code = "cb") => ({ account: DEMO_CURRENT, date, amount, code, name, text, counter: "" });
const id = (db, amount) => Number(db.prepare("SELECT id FROM tx WHERE amount = ?").get(amount).id);

test("fronted money is no cost and no income, and stays open until it comes back", () => {
  const db = store.db("main");
  commit(db, Buffer.from(toCsv([
    row("2026-03-01", -12000, "Voorbeeld Opticien", "", "bc"), row("2026-03-02", 13100, "Rabo Betaalverzoek", "NL00TEST0000000009:T. Fictief:Bril", "bv"),
    row("2026-03-05", -5000, "Winkel Fictie", "", "bc"), row("2026-03-06", -140000, "J Verzonnen"),
  ])));
  categorise(db, { id: id(db, -140000), category: "lent" });
  assert.equal(incoming(db).items.find((i) => i.amount === 13100).person, "T. Fictief");
  const before = overview(db, {}).spending;

  setFronted(db, { id: id(db, -12000), person: "T. Fictief" });
  assert.equal(overview(db, {}).spending, before - 12000);
  assert.equal(assign(db, { inId: id(db, 13100), person: "T. Fictief", outId: id(db, -12000) }).cents, 12000);
  // the fronted part is out on both sides; the rest of the request is still money back
  assert.equal(overview(db, {}).spending, 5000 - 1100);

  setFronted(db, { id: id(db, -5000), person: "Kim Voorbeeld", cents: 2000 });
  setFronted(db, { id: id(db, -140000), person: "Kim Voorbeeld" });
  const find = (name) => people(db).people.find((p) => p.name === name);
  assert.deepEqual([find("Kim Voorbeeld").fronted, find("Kim Voorbeeld").open], [142000, 142000]);
  repaidByHand(db, { id: find("Kim Voorbeeld").items.find((i) => i.cents === 2000).id });
  assert.deepEqual([find("Kim Voorbeeld").repaid, find("Kim Voorbeeld").open], [2000, 140000]);
  assert.deepEqual([find("T. Fictief").repaid, find("T. Fictief").open], [12000, 0]);

  assert.throws(() => setFronted(db, { id: id(db, -5000), person: "Ander", cents: 4000 }), /more than was paid/);
  unassign(db, { inId: id(db, 13100) });
  assert.equal(find("T. Fictief").open, 12000);
});

test("the person comes from the request's own words", () => {
  assert.equal(personGuess({ description: "Tikkie ID 1, Eten, Van Mw AB de Proef, NL00TEST1", name: "AAB INZ TIKKIE" }), "AB de Proef");
  assert.equal(personGuess({ description: "", name: "J Verzonnen" }), "J Verzonnen");
});

test("a shared cost paid through a payment service covers only its own charge each month", () => {
  const db = store.db("shared");
  commit(db, Buffer.from(toCsv([
    row("2026-01-11", -2599, "Dienst Fictie", "", "ei"), row("2026-01-20", -2600, "Dienst Fictie", "", "ei"),
    row("2026-02-11", -2999, "Dienst Fictie", "", "ei"), row("2026-02-12", -9000, "Dienst Fictie", "", "ei"),
    row("2026-01-09", 430, "K Verzonnen"),
  ])));
  saveShare(db, { outId: id(db, -2599), name: "Video", people: [{ name: "Kim", cents: 430, match: "k verzonnen" }] });
  assert.deepEqual(owed(db).shares[0].periods.map((p) => p.amount), [2999, 2599]);
});

test("the list to assign starts with this year and can take the older years along", () => {
  const db = store.db("years");
  commit(db, Buffer.from(toCsv([
    row("2025-11-01", 700, "Rabo Betaalverzoek", "NL00TEST0000000009:T. Fictief:Oud", "bv"),
    row("2026-02-01", 900, "Rabo Betaalverzoek", "NL00TEST0000000009:T. Fictief:Nieuw", "bv"),
  ])));
  assert.deepEqual(incoming(db).items.map((i) => i.amount), [900]);
  assert.deepEqual(incoming(db, { q: { older: true } }).items.map((i) => i.amount), [900, 700]);
});
