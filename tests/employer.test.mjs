// Financed costs, loans and declarations. Made-up rows only.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, toCsv } from "../lib/demo.mjs";
import { financed, loans, matchFinanced, setFinanced } from "../lib/employer.mjs";
import { commit, upgrade } from "../lib/importer.mjs";
import { categorise } from "../lib/query.mjs";
import { overview } from "../lib/reports.mjs";

const dir = mkdtempSync(join(tmpdir(), "finance-emp-"));
const store = createStore(dir, upgrade);
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

const row = (date, amount, name, text = "", counter = "") => ({ account: DEMO_CURRENT, date, amount, code: "cb", name, text, counter });
const payer = (date, amount, text) => row(date, amount, "Voorbeeld Organisatie", text);
const id = (db, amount) => Number(db.prepare("SELECT id FROM tx WHERE amount = ?").get(amount).id);

test("declarations are no income, financed costs are matched, loans stay open until paid back", () => {
  const db = store.db("main");
  commit(db, Buffer.from(toCsv([
    row("2026-02-01", -61100, "Voorbeeld School"), row("2026-05-01", -70300, "Voorbeeld School"),
    payer("2026-03-02", 61100, "DECL. OVERIGE 1"), payer("2026-03-05", 4321, "REISDECL 2"),
    row("2026-04-01", -50000, "J Fictief", "", "NL00TEST0000000009"), row("2026-06-01", 20000, "J. Fictief", "", "NL00TEST0000000009"),
  ])));
  const cat = (amount) => String(db.prepare("SELECT category FROM tx WHERE amount = ?").get(amount).category);
  assert.deepEqual([cat(61100), cat(4321)], ["workClaim", "travelClaim"]);

  setFinanced(db, { id: id(db, -61100), on: true });
  assert.equal(matchFinanced(db).linked, 1);
  const f = financed(db);
  assert.deepEqual([f.paid, f.reimbursed, f.net], [131400, 61100, 70300]);
  assert.deepEqual(f.items.map((i) => i.status), ["expected", "matched"]);

  categorise(db, { id: id(db, -50000), category: "lent" });
  categorise(db, { id: id(db, 20000), category: "lent" });
  assert.deepEqual([loans(db).items.length, loans(db).open], [1, 30000]);

  const o = overview(db, {});
  assert.equal(o.income, 0);
  // the unmatched school cost less the unlinked travel declaration; the loan is not spending
  assert.equal(o.spending, 70300 - 4321);
});
