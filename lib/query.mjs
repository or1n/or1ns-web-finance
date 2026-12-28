// Reading and changing stored transactions: filters, paged lists, the review queue, remembering a merchant, CSV export.
import { CATEGORY_IDS, GROUPS, kindOf } from "../js/categories.mjs";
import { plain, REVIEW_RULES } from "./classify.mjs";
import { transaction } from "./db.mjs";
import { ownAccounts, reclassify } from "./importer.mjs";
import { findLookup } from "./lookup.mjs";

export const PAGE_MAX = 200, EXPORT_MAX = 100_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (status, message) => Object.assign(new Error(message), { status });
const SORTS = { date: "date", amount: "amount", merchant: "merchant COLLATE NOCASE", category: "category", sub: "sub", account: "account", description: "description COLLATE NOCASE" };

/** The WHERE clause and its bound values for a filter object; anything not understood is ignored. */
export function whereSql(f = {}) {
  const parts = [], values = [];
  const add = (sql, ...v) => { parts.push(sql); values.push(...v); };
  if (DATE.test(f.from)) add("date >= ?", f.from);
  if (DATE.test(f.to)) add("date <= ?", f.to);
  if (typeof f.account === "string" && f.account) add("account = ?", f.account.slice(0, 34));
  if (Array.isArray(f.accounts) && f.accounts.length) {
    const list = f.accounts.slice(0, 20).map((a) => String(a).slice(0, 34));
    add(`account IN (${list.map(() => "?").join(",")})`, ...list);
  }
  if (CATEGORY_IDS.has(f.category)) add("category = ?", f.category);
  const group = typeof f.category === "string" && GROUPS.find((g) => `group:${g.id}` === f.category);
  if (group) add(`category IN (${group.list.map(() => "?").join(",")})`, ...group.list.map((c) => c.id));
  // several groups at once (the buttons above the list): any of them
  const groups = Array.isArray(f.groups) ? GROUPS.filter((g) => f.groups.includes(g.id)).flatMap((g) => g.list.map((c) => c.id)) : [];
  if (groups.length) add(`category IN (${groups.map(() => "?").join(",")})`, ...groups);
  if (f.sub === true) add("sub = 1");
  if (["expense", "refund", "income", "transfer"].includes(f.kind)) add("kind = ?", f.kind);
  if (typeof f.merchant === "string" && f.merchant) add("mkey = ?", f.merchant.slice(0, 120));
  if (Number.isSafeInteger(f.min)) add("abs(amount) >= ?", f.min);
  if (Number.isSafeInteger(f.max)) add("abs(amount) <= ?", f.max);
  for (const word of plain(String(f.q ?? "").slice(0, 80)).split(" ").filter(Boolean).slice(0, 6)) add("search LIKE ?", `%${word}%`);
  return { where: parts.length ? "WHERE " + parts.join(" AND ") : "", values };
}

const FIELDS = "id, account, date, amount, currency, code, name, counterIban, description, category, kind, rule, detail, merchant, mkey, manual, sub, paidBack, usedBack, forOthers, net";

export function list(db, filter, { page = 0, size = 50, sort = "date", dir = -1 } = {}) {
  const { where, values } = whereSql(filter);
  const limit = Math.min(Math.max(Number(size) || 50, 1), PAGE_MAX), offset = Math.max(Math.trunc(Number(page) || 0), 0) * limit;
  const order = `${SORTS[sort] ?? "date"} ${dir > 0 ? "ASC" : "DESC"}, id DESC`;
  // money moved between own accounts is shown apart: it is neither income nor spending
  const total = db.prepare(`SELECT count(*) AS n, coalesce(sum(CASE WHEN kind <> 'transfer' AND amount > 0 THEN net END), 0) AS income, coalesce(sum(CASE WHEN kind <> 'transfer' AND amount < 0 THEN net END), 0) AS spent, coalesce(sum(CASE WHEN kind = 'transfer' AND amount < 0 THEN -amount END), 0) AS moved, coalesce(sum(paidBack), 0) AS paidBack FROM tx_net ${where}`).get(...values);
  const rows = db.prepare(`SELECT ${cols()} FROM tx_net ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ?`).all(...values, offset);
  return { rows, total: total.n, sum: Number(total.income) + Number(total.spent), income: total.income, spent: total.spent, moved: total.moved, paidBack: total.paidBack, page: offset / limit, size: limit };
}
const cols = () => FIELDS;

/** One row with every field the bank sent, for the detail view. */
export function detail(db, id) {
  const row = db.prepare("SELECT id, account, seq, date, interestDate, amount, balance, currency, counterIban, name, ultimateName, initiatorName, counterBic, code, batchId, txRef, mandateId, creditorId, paymentRef, description, returnReason, origAmount, origCurrency, rate, category, kind, rule, detail, merchant, mkey, manual, sub, paidBack, usedBack, net FROM tx_net WHERE id = ?").get(Number(id) || 0);
  if (!row) throw fail(404, "Not found");
  const own = ownAccounts(db);
  const financed = !!db.prepare("SELECT 1 FROM financed WHERE mkey = ?").get(row.mkey);
  return { ...row, financed, note: findLookup(row.mkey, row.amount)?.note ?? "", counterOwn: !!row.counterIban && own.has(row.counterIban), counterMarked: !!db.prepare("SELECT 1 FROM own_accounts WHERE iban = ?").get(row.counterIban) };
}

/** Marks (or unmarks) a counter account as your own: money to and from it is then moved money, not income or spending. */
export function setOwnAccount(db, iban, on) {
  const clean = String(iban ?? "").replace(/ /g, "").toUpperCase().slice(0, 34);
  if (!clean) throw fail(400, "No account");
  return transaction(db, () => {
    db.prepare(on ? "INSERT OR IGNORE INTO own_accounts(iban) VALUES (?)" : "DELETE FROM own_accounts WHERE iban = ?").run(clean);
    reclassify(db);
    return { ok: true };
  });
}

/** Marks one transaction (or, with `remember`, every one of its merchant) as a subscription or not. */
export function setSubscription(db, { id, sub, remember }) {
  const row = db.prepare("SELECT id, mkey FROM tx WHERE id = ?").get(Number(id) || 0);
  if (!row) throw fail(404, "Not found");
  const value = sub ? 1 : 0;
  return transaction(db, () => {
    if (remember && row.mkey) {
      db.prepare("INSERT INTO memory_sub(mkey, sub) VALUES (?, ?) ON CONFLICT(mkey) DO UPDATE SET sub = excluded.sub").run(row.mkey, value);
      return { ok: true, applied: Number(db.prepare("UPDATE tx SET sub = ?, subManual = 0 WHERE mkey = ?").run(value, row.mkey).changes) };
    }
    db.prepare("UPDATE tx SET sub = ?, subManual = 1 WHERE id = ?").run(value, row.id);
    return { ok: true, applied: 1 };
  });
}

/** Guessed rows grouped by merchant, biggest amount first.
 * @param {any} db @param {{ page?: any, size?: any, filter?: any }} [o] */
export function review(db, { page = 0, size = 20, filter = {} } = {}) {
  const limit = Math.min(Math.max(Number(size) || 20, 1), 100), offset = Math.max(Math.trunc(Number(page) || 0), 0) * limit;
  const marks = [...REVIEW_RULES].map(() => "?").join(",");
  const period = whereSql({ from: filter?.from, to: filter?.to, accounts: filter?.accounts });
  const where = `${period.where ? period.where + " AND" : "WHERE"} manual = 0 AND rule IN (${marks}) AND NOT (amount > 0 AND usedBack >= amount)`;
  const bound = [...period.values, ...REVIEW_RULES];
  const groups = db.prepare(`SELECT mkey, max(merchant) AS merchant, category, count(*) AS n, sum(net) AS sum, max(date) AS last, max(id) AS id, max(rule) AS rule FROM tx_net ${where} GROUP BY mkey, amount > 0 ORDER BY sum(abs(amount)) DESC, mkey LIMIT ${limit} OFFSET ?`).all(...bound, offset);
  const count = db.prepare(`SELECT count(*) AS n, count(DISTINCT mkey || (amount > 0)) AS g FROM tx_net ${where}`).get(...bound);
  return { groups, rows: count.n, total: count.g, page: offset / limit, size: limit };
}

/**
 * Sets the category of one transaction. With `remember` the choice is stored for the merchant and applies to all its
 * transactions, also ones imported later (except rows that were set one by one).
 */
export function categorise(db, { id, category, remember }) {
  if (!CATEGORY_IDS.has(category)) throw fail(400, "Unknown category");
  const row = db.prepare("SELECT id, amount, mkey, merchant FROM tx WHERE id = ?").get(Number(id) || 0);
  if (!row) throw fail(404, "Not found");
  return transaction(db, () => {
    if (remember && row.mkey) {
      db.prepare("INSERT INTO memory(mkey, category, merchant) VALUES (?, ?, ?) ON CONFLICT(mkey) DO UPDATE SET category = excluded.category").run(row.mkey, category, row.merchant);
      db.prepare("UPDATE tx SET manual = 0 WHERE id = ?").run(row.id);
      reclassify(db);
    } else db.prepare("UPDATE tx SET category = ?, kind = ?, rule = 'manual', detail = '', manual = 1 WHERE id = ?").run(category, kindOf(category, Number(row.amount)), row.id);
    return { ok: true, applied: remember && row.mkey ? Number(db.prepare("SELECT count(*) AS n FROM tx WHERE mkey = ?").get(row.mkey).n) : 1 };
  });
}

export const memoryList = (db) => db.prepare("SELECT mkey, merchant, category FROM memory ORDER BY merchant COLLATE NOCASE LIMIT 2000").all();
export function forget(db, mkey) {
  return transaction(db, () => { const n = Number(db.prepare("DELETE FROM memory WHERE mkey = ?").run(String(mkey)).changes); reclassify(db); return { removed: n }; });
}

export function accounts(db) {
  return db.prepare("SELECT a.iban, a.name, a.currency, count(t.id) AS rows, min(t.date) AS first, max(t.date) AS last, (SELECT balance FROM tx WHERE account = a.iban AND balance IS NOT NULL ORDER BY date DESC, seq DESC LIMIT 1) AS balance FROM accounts a LEFT JOIN tx t ON t.account = a.iban GROUP BY a.iban ORDER BY a.iban").all();
}
export function renameAccount(db, iban, name) {
  if (!db.prepare("UPDATE accounts SET name = ? WHERE iban = ?").run(String(name ?? "").slice(0, 40), String(iban)).changes) throw fail(404, "Not found");
  return { ok: true };
}
export const imports = (db) => db.prepare("SELECT id, at, added, skipped FROM imports ORDER BY id DESC LIMIT 100").all();

/** A quoted cell; text a spreadsheet would run as a formula gets a leading quote mark. */
export function cell(v) {
  let s = String(v ?? "");
  if (typeof v === "string" && /^[=+@\t\r-]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export const euros = (cents) => (cents < 0 ? "-" : "") + Math.trunc(Math.abs(cents) / 100) + "," + String(Math.abs(cents) % 100).padStart(2, "0");

export function exportCsv(db, filter) {
  const { where, values } = whereSql(filter);
  const rows = db.prepare(`SELECT ${cols()} FROM tx_net ${where} ORDER BY date DESC, id DESC LIMIT ?`).all(...values, EXPORT_MAX);
  const head = ["date", "account", "amount", "currency", "merchant", "name", "description", "code", "category", "kind", "counter account", "subscription", "paid back", "net"];
  const out = [head, ...rows.map((r) => [r.date, r.account, { raw: euros(Number(r.amount)) }, r.currency, r.merchant, r.name, r.description, r.code, r.category, r.kind, r.counterIban, r.sub ? "yes" : "", { raw: euros(Number(r.paidBack)) }, { raw: euros(Number(r.net)) }])];
  // semicolon and decimal comma: what a Dutch spreadsheet opens as columns and numbers
  return "﻿" + out.map((r) => r.map((v) => (v && typeof v === "object" ? v.raw : cell(v))).join(";")).join("\r\n") + "\r\n";
}
