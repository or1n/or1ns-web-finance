// One SQLite file per profile: <data>/finance.db ("main") or <data>/profiles/<name>/finance.db. Money is integer cents.

import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { own } from "./own.mjs";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts(iban TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', currency TEXT NOT NULL DEFAULT 'EUR');
CREATE TABLE IF NOT EXISTS imports(id INTEGER PRIMARY KEY, at TEXT NOT NULL, added INTEGER NOT NULL, skipped INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tx(
  id INTEGER PRIMARY KEY, account TEXT NOT NULL, seq TEXT NOT NULL, date TEXT NOT NULL, interestDate TEXT NOT NULL,
  amount INTEGER NOT NULL, balance INTEGER, currency TEXT NOT NULL, counterIban TEXT NOT NULL, name TEXT NOT NULL, ultimateName TEXT NOT NULL,
  initiatorName TEXT NOT NULL, counterBic TEXT NOT NULL, code TEXT NOT NULL, batchId TEXT NOT NULL, txRef TEXT NOT NULL, mandateId TEXT NOT NULL,
  creditorId TEXT NOT NULL, paymentRef TEXT NOT NULL, description TEXT NOT NULL, returnReason TEXT NOT NULL, origAmount INTEGER,
  origCurrency TEXT NOT NULL, rate TEXT NOT NULL, search TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'uncategorised', kind TEXT NOT NULL DEFAULT 'expense', rule TEXT NOT NULL DEFAULT 'noRule',
  detail TEXT NOT NULL DEFAULT '', merchant TEXT NOT NULL DEFAULT '', mkey TEXT NOT NULL DEFAULT '', manual INTEGER NOT NULL DEFAULT 0,
  importId INTEGER NOT NULL, UNIQUE(account, seq));
CREATE INDEX IF NOT EXISTS tx_date ON tx(date, id);
CREATE INDEX IF NOT EXISTS tx_key ON tx(mkey);
CREATE TABLE IF NOT EXISTS memory(mkey TEXT PRIMARY KEY, category TEXT NOT NULL, merchant TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memory_sub(mkey TEXT PRIMARY KEY, sub INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS own_accounts(iban TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- paybacks: money received that pays back money paid, by account and sequence number so a new import keeps the links
CREATE TABLE IF NOT EXISTS paybacks(inAccount TEXT NOT NULL, inSeq TEXT NOT NULL, outAccount TEXT NOT NULL, outSeq TEXT NOT NULL,
  cents INTEGER NOT NULL CHECK (cents > 0), source TEXT NOT NULL, confidence INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY(inAccount, inSeq, outAccount, outSeq));
CREATE INDEX IF NOT EXISTS paybacks_out ON paybacks(outAccount, outSeq);
CREATE TABLE IF NOT EXISTS payback_no(inAccount TEXT NOT NULL, inSeq TEXT NOT NULL, outAccount TEXT NOT NULL, outSeq TEXT NOT NULL, PRIMARY KEY(inAccount, inSeq, outAccount, outSeq));
CREATE TABLE IF NOT EXISTS payback_expect(account TEXT NOT NULL, seq TEXT NOT NULL, cents INTEGER NOT NULL, PRIMARY KEY(account, seq));
CREATE TABLE IF NOT EXISTS payback_rules(id INTEGER PRIMARY KEY, name TEXT NOT NULL, mkey TEXT NOT NULL, merchant TEXT NOT NULL, weekday INTEGER NOT NULL, words TEXT NOT NULL, days INTEGER NOT NULL, maxCents INTEGER NOT NULL, auto INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS payback_shares(id INTEGER PRIMARY KEY, name TEXT NOT NULL, mkey TEXT NOT NULL, merchant TEXT NOT NULL, since TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payback_people(shareId INTEGER NOT NULL, name TEXT NOT NULL, cents INTEGER NOT NULL, match TEXT NOT NULL);
-- money fronted for a person (the whole payment or a part), and money received that a person paid back
CREATE TABLE IF NOT EXISTS fronted(account TEXT NOT NULL, seq TEXT NOT NULL, person TEXT NOT NULL, cents INTEGER NOT NULL CHECK (cents > 0), hand INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', PRIMARY KEY(account, seq, person));
CREATE TABLE IF NOT EXISTS fronted_in(account TEXT NOT NULL, seq TEXT NOT NULL, person TEXT NOT NULL, cents INTEGER NOT NULL CHECK (cents > 0), PRIMARY KEY(account, seq));
-- the owner's word on an employer payment: 'salary' or 'irregular'
CREATE TABLE IF NOT EXISTS employer_mark(account TEXT NOT NULL, seq TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY(account, seq));
-- what the owner says about a fixed cost: '' as found, 'yes' it is one, 'no' it is not, 'cancelled'; note is what it is for
CREATE TABLE IF NOT EXISTS memory_fixed(k TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '');
-- expected fixed costs the owner entered or confirmed; docKey is the archive document and kind it came from
CREATE TABLE IF NOT EXISTS expected(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, payee TEXT NOT NULL, cents INTEGER NOT NULL CHECK (cents > 0), cadence TEXT NOT NULL,
  fromDate TEXT NOT NULL DEFAULT '', toDate TEXT NOT NULL DEFAULT '', k TEXT NOT NULL DEFAULT '', docKey TEXT UNIQUE, docTitle TEXT NOT NULL DEFAULT '', at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS expected_no(docKey TEXT PRIMARY KEY);
-- payees whose costs the employer pays (by merchant key)
CREATE TABLE IF NOT EXISTS financed(mkey TEXT PRIMARY KEY);
-- payslips: pay figures only (no name, BSN or account number); hash is of the file, key of the figures as read
CREATE TABLE IF NOT EXISTS payslip(id INTEGER PRIMARY KEY, hash TEXT NOT NULL UNIQUE, key TEXT NOT NULL UNIQUE, employer TEXT NOT NULL, period TEXT NOT NULL,
  payDate TEXT NOT NULL, gross INTEGER NOT NULL, taxable INTEGER NOT NULL, taxWithheld INTEGER NOT NULL, net INTEGER NOT NULL, ikb INTEGER NOT NULL,
  holidayPay INTEGER NOT NULL, pension INTEGER NOT NULL, reimbursed INTEGER NOT NULL, travel INTEGER NOT NULL, unmatched INTEGER NOT NULL,
  cum TEXT NOT NULL, lines TEXT NOT NULL, edited INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
-- annual statements of a benefit payer: the year's wage and wage tax withheld
CREATE TABLE IF NOT EXISTS annual(id INTEGER PRIMARY KEY, doc TEXT NOT NULL UNIQUE, year TEXT NOT NULL, employer TEXT NOT NULL, wage INTEGER NOT NULL, tax INTEGER NOT NULL);
-- government letters: the figures read from them; the text and the PDFs stay in the letters folder
CREATE TABLE IF NOT EXISTS letter(id INTEGER PRIMARY KEY, messageId TEXT NOT NULL UNIQUE, folder TEXT NOT NULL, date TEXT NOT NULL, sender TEXT NOT NULL,
  subject TEXT NOT NULL, kind TEXT NOT NULL, cents INTEGER NOT NULL, due TEXT NOT NULL, reference TEXT NOT NULL, files TEXT NOT NULL,
  handled TEXT NOT NULL DEFAULT '', edited INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
-- the owner's word that a payment is, or is not, fuel; without a row the category decides
CREATE TABLE IF NOT EXISTS fuel_mark(account TEXT NOT NULL, seq TEXT NOT NULL, fuel INTEGER NOT NULL, PRIMARY KEY(account, seq));
`;

// columns added later: only ever added, so older data stays as it is
const ADDED = [["sub", "ALTER TABLE tx ADD COLUMN sub INTEGER NOT NULL DEFAULT 0"], ["subManual", "ALTER TABLE tx ADD COLUMN subManual INTEGER NOT NULL DEFAULT 0"]];
// a shared cost remembers the price and day of the month it was made from
const ADDED_SHARE = [["cents", "ALTER TABLE payback_shares ADD COLUMN cents INTEGER NOT NULL DEFAULT 0"], ["day", "ALTER TABLE payback_shares ADD COLUMN day INTEGER NOT NULL DEFAULT 0"]];
function addColumns(d) {
  for (const [table, added] of [["tx", ADDED], ["payback_shares", ADDED_SHARE]]) {
    const have = new Set(d.prepare("SELECT name FROM pragma_table_info(?)").all(table).map((c) => c.name));
    for (const [name, sql] of added) if (!have.has(name)) d.exec(sql);
  }
}

// a table renamed since the data was written keeps its rows; the file is copied first
function renameTables(d, file) {
  const has = (name) => !!d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  const ident = (name) => `"${name}"`;   // only names that passed the pattern below
  const todo = Object.entries(own.renameTables).filter(([from, to]) => /^[a-z_]+$/.test(from) && /^[a-z_]+$/.test(to) && has(from) && !has(to));
  if (!todo.length) return;
  d.prepare("VACUUM INTO ?").run(`${file}.before-rename-${Date.now()}.bak`);
  for (const [from, to] of todo) d.exec(`ALTER TABLE ${ident(from)} RENAME TO ${ident(to)}`);
}

export function createStore(dir, onOpen) {
  const open = new Map();
  const folderOf = (profile) => (profile === "main" ? dir : join(dir, "profiles", profile));
  const fileOf = (profile) => join(folderOf(profile), "finance.db");
  return {
    fileOf,
    exists: (profile) => existsSync(fileOf(profile)),
    /** The profile's database, created on first use. */
    db(profile) {
      let d = open.get(profile);
      if (!d) {
        mkdirSync(folderOf(profile), { recursive: true });
        d = new DatabaseSync(fileOf(profile));
        d.exec("PRAGMA busy_timeout = 3000");
        renameTables(d, fileOf(profile));
        d.exec(SCHEMA);
        addColumns(d);
        netView(d);
        onOpen?.(d, folderOf(profile));
        open.set(profile, d);
      }
      return d;
    },
    close() { for (const d of open.values()) d.close(); open.clear(); },
  };
}

// every transaction with what was paid back on it (money paid) or what of it was a payback (money received); net is what counts
function netView(d) {
  const cols = d.prepare("PRAGMA table_info(tx)").all().map((c) => "t." + c.name).join(", ");
  const paid = "coalesce((SELECT sum(p.cents) FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq AND i.kind <> 'transfer' WHERE p.outAccount = t.account AND p.outSeq = t.seq AND t.kind <> 'transfer'), 0)";
  const used = "coalesce((SELECT sum(p.cents) FROM paybacks p JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq AND o.kind <> 'transfer' WHERE p.inAccount = t.account AND p.inSeq = t.seq AND t.kind <> 'transfer'), 0)";
  // what was fronted (or repaid by a named person) beyond what a link already takes out
  const own = "max(min(CASE WHEN t.amount < 0 THEN coalesce((SELECT sum(f.cents) FROM fronted f WHERE f.account = t.account AND f.seq = t.seq), 0) ELSE coalesce((SELECT a.cents FROM fronted_in a WHERE a.account = t.account AND a.seq = t.seq), 0) END, abs(t.amount)) - min(CASE WHEN t.amount < 0 THEN " + paid + " ELSE " + used + " END, abs(t.amount)), 0)";
  // a temporary view: it lives with this connection only and nothing of it is stored in the file
  d.exec("CREATE TEMP VIEW tx_net AS SELECT " + cols + ", min(" + paid + ", abs(t.amount)) AS paidBack, min(" + used + ", abs(t.amount)) AS usedBack, " + own + " AS forOthers, t.amount + min(" + paid + ", abs(t.amount)) - min(" + used + ", abs(t.amount)) + CASE WHEN t.amount < 0 THEN " + own + " ELSE -" + own + " END AS net FROM main.tx t");
}

/** Runs fn inside one transaction: all of it or nothing. */
export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try { const out = fn(); db.exec("COMMIT"); return out; }
  catch (e) { db.exec("ROLLBACK"); throw e; }
}
