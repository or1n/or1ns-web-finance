// Preview and import of a parsed export, and (re)categorising what is stored.
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { classify, merchantKey, plain } from "./classify.mjs";
import { transaction } from "./db.mjs";
import { lookupText } from "./lookup.mjs";
import { autoMatch } from "./paybacks.mjs";
import { parseRabo } from "./rabo-csv.mjs";

const COLUMNS = ["account", "seq", "date", "interestDate", "amount", "balance", "currency", "counterIban", "name", "ultimateName", "initiatorName",
  "counterBic", "code", "batchId", "txRef", "mandateId", "creditorId", "paymentRef", "description", "returnReason", "origAmount", "origCurrency", "rate"];

/** Without a sequence number the row is identified by what it says (and the balance after it). */
export const seqOf = (t) => t.seq || "h" + createHash("sha256").update([t.date, t.amount, t.balance, t.counterIban, t.name, t.description, t.txRef].join("|")).digest("hex").slice(0, 24);

/**
 * Splits parsed rows into new ones, ones already stored (same account and sequence number, same date and amount) and conflicts
 * (same number, different content: never overwritten, never added).
 */
export function diff(db, rows) {
  const find = db.prepare("SELECT date, amount FROM tx WHERE account = ? AND seq = ?");
  const seen = new Map(), fresh = [], duplicates = [], conflicts = [];
  for (const row of rows) {
    const t = { ...row, seq: seqOf(row) }, id = t.account + "|" + t.seq;
    const before = seen.get(id) ?? find.get(t.account, t.seq);
    if (!before) { fresh.push(t); seen.set(id, t); }
    else if (before.date === t.date && before.amount === t.amount) duplicates.push(t);
    else conflicts.push(t);
  }
  return { fresh, duplicates, conflicts };
}

export function preview(db, bytes) {
  const p = parseRabo(bytes), d = diff(db, p.rows);
  const codes = {}, accounts = new Map();
  let from = "", to = "";
  for (const t of p.rows) {
    codes[t.code] = (codes[t.code] || 0) + 1;
    const a = accounts.get(t.account) ?? { iban: t.account, currency: t.currency, rows: 0 };
    a.rows++; accounts.set(t.account, a);
    if (!from || t.date < from) from = t.date;
    if (t.date > to) to = t.date;
  }
  return {
    encoding: p.encoding, delimiter: p.delimiter, mapping: p.mapping, unknownHeaders: p.unknownHeaders, errors: p.errors, errorCount: p.errorCount,
    total: p.rows.length, fresh: d.fresh.length, duplicates: d.duplicates.length, conflicts: d.conflicts.length, from, to,
    accounts: [...accounts.values()], codes,
    sample: (d.fresh.length ? d.fresh : p.rows).slice(0, 10).map((t) => ({ date: t.date, amount: t.amount, currency: t.currency, code: t.code, name: t.name, description: t.description.slice(0, 120) })),
  };
}

export function commit(db, bytes, now = new Date()) {
  const p = parseRabo(bytes);
  const out = transaction(db, () => {
    const d = diff(db, p.rows);
    const skipped = d.duplicates.length + d.conflicts.length;
    if (!d.fresh.length) return { id: null, added: 0, skipped, conflicts: d.conflicts.length };
    const id = Number(db.prepare("INSERT INTO imports(at, added, skipped) VALUES (?, ?, ?)").run(now.toISOString(), d.fresh.length, skipped).lastInsertRowid);
    const account = db.prepare("INSERT OR IGNORE INTO accounts(iban, currency) VALUES (?, ?)");
    const cols = () => COLUMNS.join(",");
    const marks = COLUMNS.map(() => "?").join(",");
    const add = db.prepare(`INSERT INTO tx(${cols()}, search, importId) VALUES (${marks}, ?, ?)`);
    for (const t of d.fresh) {
      account.run(t.account, t.currency);
      add.run(...COLUMNS.map((c) => t[c]), plain(`${t.name} ${t.ultimateName} ${t.description} ${t.counterIban} ${t.paymentRef}`), id);
    }
    reclassify(db);
    return { id, added: d.fresh.length, skipped, conflicts: d.conflicts.length };
  });
  // shared costs and group buy rules take the new money at once
  return { ...out, linked: autoMatch(db).linked };
}

/** The owner's account numbers: the imported ones and the ones marked as their own. */
export const ownAccounts = (db) => new Set(db.prepare("SELECT iban FROM accounts UNION SELECT iban FROM own_accounts").all().map((r) => String(r.iban)));

/**
 * Runs the rules again over every row. A category set by hand stays, and so does a subscription mark set by hand
 * (new accounts turn earlier payments into transfers).
 */
export function reclassify(db) {
  const own = ownAccounts(db);
  const memory = new Map(db.prepare("SELECT mkey, category FROM memory").all().map((r) => [String(r.mkey), String(r.category)]));
  const marks = new Map(db.prepare("SELECT mkey, sub FROM memory_sub").all().map((r) => [String(r.mkey), Number(r.sub)]));
  const spendMerchants = new Set(db.prepare("SELECT name, ultimateName FROM tx WHERE amount < 0").all().map((r) => merchantKey(r.name || r.ultimateName)));
  const rows = db.prepare("SELECT id, account, amount, counterIban, name, ultimateName, initiatorName, description, code, returnReason, manual, subManual FROM tx").all();
  const set = db.prepare("UPDATE tx SET category = ?, kind = ?, rule = ?, detail = ?, merchant = ?, mkey = ? WHERE id = ?");
  const name = db.prepare("UPDATE tx SET merchant = ? WHERE id = ?");
  const mark = db.prepare("UPDATE tx SET sub = ? WHERE id = ?");
  for (const r of rows) {
    const c = classify(r, { own, memory, spendMerchants });
    if (!r.manual) set.run(c.category, c.kind, c.rule, c.detail, c.merchant, c.key, r.id);
    else name.run(c.merchant, r.id);
    if (!r.subManual) mark.run(marks.get(c.key) ?? c.sub, r.id);
  }
  return rows.length;
}

/** Raise when the rules change: stored rows are then sorted again on the next start, after a copy of the database is kept. */
export const RULES_VERSION = 4;
export function upgrade(db, folder, now = new Date()) {
  const version = RULES_VERSION + ":" + createHash("sha256").update(lookupText()).digest("hex").slice(0, 12);
  if (db.prepare("SELECT v FROM meta WHERE k = 'rules'").get()?.v === version) return false;
  if (db.prepare("SELECT 1 FROM tx LIMIT 1").get()) {
    mkdirSync(join(folder, "backups"), { recursive: true });
    db.prepare("VACUUM INTO ?").run(join(folder, "backups", `finance-before-rules-${now.toISOString().replace(/[:.]/g, "-")}.db`));
    transaction(db, () => reclassify(db));
  }
  db.prepare("INSERT INTO meta(k, v) VALUES ('rules', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(version);
  return true;
}

/** Takes one import back: only the rows it added are removed. */
export function undoImport(db, id) {
  return transaction(db, () => {
    const removed = Number(db.prepare("DELETE FROM tx WHERE importId = ?").run(id).changes);
    db.prepare("DELETE FROM imports WHERE id = ?").run(id);
    db.exec("DELETE FROM accounts WHERE iban NOT IN (SELECT account FROM tx)");
    reclassify(db);
    return { removed };
  });
}
