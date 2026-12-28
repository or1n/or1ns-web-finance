// Import, duplicates, totals, review, recurring and export on a temporary database with synthetic rows.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import { DEMO_CURRENT, DEMO_SAVINGS, demoCsv, toCsv } from "../lib/demo.mjs";
import { commit, preview, undoImport } from "../lib/importer.mjs";
import { accounts, categorise, detail, exportCsv, forget, list, review, whereSql } from "../lib/query.mjs";
import { overview, recurring, rhythm } from "../lib/reports.mjs";

const dir = mkdtempSync(join(tmpdir(), "finance-test-"));
const store = createStore(dir);
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
const row = (o) => ({ account: DEMO_CURRENT, date: "2026-01-05", amount: -1000, code: "bc", name: "Winkeltje Fictie", ...o });
const csv = (...rows) => Buffer.from(toCsv(rows));

test("preview stores nothing; importing twice adds nothing the second time", () => {
  const db = store.db("main"), bytes = demoCsv();
  const p = preview(db, bytes);
  assert.equal(p.duplicates, 0);
  assert.equal(list(db, {}).total, 0);
  const first = commit(db, bytes);
  assert.equal(first.added, p.fresh);
  const again = commit(db, bytes);
  assert.deepEqual([again.added, again.skipped, again.id], [0, p.total, null]);
  assert.equal(accounts(db).length, 2);
});

test("the same sequence number with other content is a conflict and overwrites nothing", () => {
  const db = store.db("conflict");
  commit(db, csv(row({})));
  const p = preview(db, csv(row({ amount: -9999 })));
  assert.deepEqual([p.fresh, p.duplicates, p.conflicts], [0, 0, 1]);
  commit(db, csv(row({ amount: -9999 })));
  assert.equal(list(db, {}).rows[0].amount, -1000);
});

test("overview: own transfers are left out, refunds come off spending, cents stay whole", () => {
  const db = store.db("sums");
  commit(db, csv(
    row({ date: "2026-01-02", amount: 200000, code: "sb", name: "Werkgever" }),
    row({ date: "2026-01-03", amount: -10, name: "Albert Heijn" }), row({ date: "2026-01-04", amount: -20, name: "Albert Heijn" }),
    row({ date: "2026-01-05", amount: -5000, name: "bol.com" }), row({ date: "2026-01-09", amount: 2000, code: "cb", name: "bol.com" }),
    row({ date: "2026-02-01", amount: -30000, code: "bg", counter: DEMO_SAVINGS, name: "J" }),
    { ...row({ date: "2026-02-01", amount: 30000, code: "bg", counter: DEMO_CURRENT, name: "J" }), account: DEMO_SAVINGS },
  ));
  const o = overview(db, {});
  assert.deepEqual([o.income, o.spending, o.refunds, o.net, o.moved], [200000, 3030, 2000, 196970, 30000]);
  assert.equal(o.categories.find((c) => c.category === "groceries").spent, 30);
  assert.deepEqual(o.months.map((m) => m.month), ["2026-01", "2026-02"]);
  assert.equal(overview(db, { from: "2026-02-01" }).count, 2);
});

test("a second account added later turns earlier payments into transfers", () => {
  const db = store.db("later");
  commit(db, csv(row({ code: "bg", counter: DEMO_SAVINGS, name: "J" })));
  assert.equal(list(db, {}).rows[0].kind, "expense");
  commit(db, csv({ ...row({ amount: 1000, code: "bg", counter: DEMO_CURRENT, name: "J" }), account: DEMO_SAVINGS }));
  assert.ok(list(db, {}).rows.every((r) => r.kind === "transfer"));
});

test("review queue, remember and forget", () => {
  const db = store.db("review");
  commit(db, csv(row({}), row({ date: "2026-01-08" })));
  const g = review(db).groups;
  assert.equal(g.length, 1);
  assert.equal(g[0].n, 2);
  assert.equal(categorise(db, { id: g[0].id, category: "shopping", remember: true }).applied, 2);
  assert.equal(review(db).total, 0);
  commit(db, csv(row({}), row({ date: "2026-01-08" }), row({ date: "2026-01-09" })));
  assert.equal(list(db, { category: "shopping" }).total, 3);
  forget(db, g[0].mkey);
  assert.equal(review(db).rows, 3);
  assert.throws(() => categorise(db, { id: g[0].id, category: "nope" }), (e) => e.status === 400);
});

test("one row set by hand stays, also after another import", () => {
  const db = store.db("manual");
  commit(db, csv(row({})));
  categorise(db, { id: 1, category: "gifts", remember: false });
  commit(db, csv(row({}), row({ date: "2026-01-07" })));
  assert.equal(detail(db, 1).category, "gifts");
  assert.equal(detail(db, 1).rule, "manual");
});

test("search, paging and sorting are bound values, not SQL", () => {
  const db = store.db("main");
  assert.ok(list(db, { q: "albert" }).total > 0);
  assert.equal(list(db, { q: "' OR zzzz --" }).total, 0);
  const page = list(db, {}, { size: 5, page: 1, sort: "amount); DROP TABLE tx", dir: 1 });
  assert.equal(page.rows.length, 5);
  assert.equal(list(db, {}, { size: 100000 }).size, 200);
  assert.ok(!whereSql({ from: "x' --" }).where);
});

test("undo removes exactly what one import added", () => {
  const db = store.db("undo");
  commit(db, csv(row({})));
  const second = commit(db, csv(row({}), row({ date: "2026-01-20" })));
  assert.equal(undoImport(db, second.id).removed, 1);
  assert.equal(list(db, {}).total, 1);
});

test("export: decimal comma, and no cell that a spreadsheet would run", () => {
  const db = store.db("export");
  commit(db, csv(row({ name: "=HYPERLINK(1)", amount: -5 })));
  const out = exportCsv(db, {});
  assert.match(out, /;-0,05;/);
  assert.match(out, /"'=HYPERLINK\(1\)"/);
});

test("recurring: a steady monthly payment is found, irregular shopping is not", () => {
  const months = [1, 2, 3, 4].map((m) => ({ date: `2026-0${m}-12`, amount: -1399, code: "ei" }));
  assert.deepEqual([rhythm(months).cadence, rhythm(months).yearly], ["monthly", 16788]);
  assert.equal(rhythm([{ date: "2026-01-01", amount: -100, code: "bc" }, { date: "2026-01-04", amount: -900, code: "bc" }, { date: "2026-02-20", amount: -350, code: "bc" }]), null);
  const shop = [1, 2, 3, 4].map((m) => ({ date: `2026-0${m}-10`, amount: -4200 - m * 170, code: "bc" }));
  assert.equal(rhythm(shop), null, "card payments with changing amounts are shopping, not a subscription");
  const names = recurring(store.db("main"), {}).items.map((i) => i.merchant);
  for (const n of ["Netflix", "Spotify", "Voorbeeld Woningstichting"]) assert.ok(names.includes(n), n);
});
