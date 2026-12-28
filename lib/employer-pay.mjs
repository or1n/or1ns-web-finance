// The irregular payments from your employer: list them, suggest and search the expenses they repay, link them. A link is a payback
// (lib/paybacks.mjs), so every total already leaves both sides out; "this is real income" is its "not a payback" mark.
import { plain } from "./classify.mjs";
import { transaction } from "./db.mjs";
import { amountOf, isEmployer, regularPay, suggestFor } from "./employer-match.mjs";
import { own } from "./own.mjs";
import { link } from "./paybacks.mjs";

const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
export const STATUSES = ["open", "linked", "real", "salary", "all"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SEARCH_MAX = 50;

const brief = (r) => ({ id: r.id, date: r.date, amount: r.amount, currency: r.currency, merchant: r.merchant || r.name || r.code, description: String(r.description).slice(0, 140), category: r.category });
const expense = (r) => ({ ...brief(r), cents: -r.amount - r.paidBack });

const openExpenses = (db) => db.prepare("SELECT id, account, seq, date, amount, currency, code, name, description, category, merchant, mkey, paidBack FROM tx_net WHERE amount < 0 AND kind = 'expense' AND -amount > paidBack ORDER BY date, id").all();
const rejected = (db) => new Set(db.prepare("SELECT inAccount || ' ' || inSeq || ' ' || outAccount || ' ' || outSeq AS k FROM payback_no").all().map((r) => String(r.k)));

/** Every payment from your employer with what it is: regular pay or not, and open, linked or real income. Newest first. */
export function payments(db) {
  const rows = db.prepare("SELECT id, account, seq, date, amount, currency, code, name, ultimateName, description, search, category, merchant, usedBack FROM tx_net WHERE amount > 0 AND kind <> 'transfer' ORDER BY date DESC, id DESC").all().filter(isEmployer);
  const regular = regularPay(rows.map((r) => ({ id: Number(r.id), date: String(r.date), amount: Number(r.amount), text: String(r.description) })));
  const marks = new Map(db.prepare("SELECT account || ' ' || seq AS k, state FROM employer_mark").all().map((r) => [String(r.k), String(r.state)]));
  const no = rejected(db);
  return rows.map((r) => {
    const mark = marks.get(`${r.account} ${r.seq}`), salary = mark ? mark === "salary" : regular.has(Number(r.id));
    const open = Number(r.amount) - Number(r.usedBack);
    const status = open <= 0 ? "linked" : salary ? "salary" : no.has(`${r.account} ${r.seq}  `) ? "real" : "open";
    return { row: r, open, status };
  });
}

const linksOf = (db, r) => db.prepare("SELECT o.id, o.date, o.merchant, o.description, p.cents FROM paybacks p JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq AND o.kind <> 'transfer' WHERE p.inAccount = ? AND p.inSeq = ? ORDER BY o.date, o.id").all(r.account, r.seq)
  .map((l) => ({ ...l, description: String(l.description).slice(0, 140) }));

/** Which payees and kinds of cost the owner linked to employer money before, and which links they refused or took back. */
export function habits(db) {
  const paid = new Map(), kinds = new Set(), refused = new Map();
  const count = (map, key) => key && map.set(key, (map.get(key) ?? 0) + 1);
  const joined = (from) => db.prepare("SELECT i.name, i.ultimateName, o.mkey, o.category FROM " + from + " p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq").all().filter(isEmployer);
  for (const r of joined("paybacks")) { count(paid, String(r.mkey)); kinds.add(String(r.category)); }
  for (const r of joined("payback_no")) count(refused, String(r.mkey));
  return { paid, kinds, refused };
}

/** The suggestions for one open payment, without the expenses the owner said no to. */
function suggestion(p, all, expenses, no, learnt) {
  const r = p.row, pool = expenses.filter((e) => !no.has(`${r.account} ${r.seq} ${e.account} ${e.seq}`))
    .map((e) => ({ id: Number(e.id), date: String(e.date), cents: -Number(e.amount) - Number(e.paidBack), category: String(e.category), mkey: String(e.mkey), row: e }));
  const asPayment = (x) => ({ date: String(x.row.date), open: x.open, text: String(x.row.description) });
  return suggestFor(asPayment(p), pool, { habits: learnt, others: all.filter((x) => x !== p && x.status === "open").map(asPayment) });
}

export function list(db, { status = "open", q = "", page = 0, size = 10 } = {}) {
  const all = payments(db), want = STATUSES.includes(status) ? status : "open";
  const amount = amountOf(q), word = amount === null ? plain(String(q ?? "").slice(0, 60)) : "";
  const shown = all.filter((p) => (want === "all" || p.status === want) && (amount === null ? !word || `${p.row.search} ${p.row.date.replaceAll("-", " ")}`.includes(word) : p.row.amount === amount));
  const limit = Math.min(Math.max(Math.trunc(Number(size)) || 10, 1), 50);
  const at = Math.min(Math.max(Math.trunc(Number(page)) || 0, 0), Math.max(Math.ceil(shown.length / limit) - 1, 0));
  const expenses = openExpenses(db), no = rejected(db), learnt = habits(db);
  const items = shown.slice(at * limit, at * limit + limit).map((p) => {
    const s = p.status === "open" ? suggestion(p, all, expenses, no, learnt) : { options: [], sure: false };
    return { ...brief(p.row), status: p.status, open: p.open, sure: s.sure, links: linksOf(db, p.row),
      options: s.options.map((o) => ({ parts: o.parts.map((x) => expense(x.row)), score: o.score, reasons: o.reasons })) };
  });
  const sum = (state) => all.filter((p) => p.status === state).reduce((t, p) => ({ n: t.n + 1, cents: t.cents + (state === "linked" ? Number(p.row.amount) : p.open) }), { n: 0, cents: 0 });
  return { employer: own.employerName, total: shown.length, page: at, size: limit, counts: Object.fromEntries(STATUSES.filter((s) => s !== "all").map((s) => [s, sum(s)])), all: all.length, items };
}

const SEARCH_SQL = `SELECT id, date, amount, currency, code, name, description, category, merchant, paidBack, count(*) OVER () AS found FROM tx_net
  WHERE amount < 0 AND kind = 'expense' AND -amount > paidBack AND (? IS NULL OR -amount = ? OR -amount - paidBack = ?)
  AND search LIKE ? AND search LIKE ? AND search LIKE ? AND search LIKE ? AND search LIKE ? AND search LIKE ? AND date >= ? AND date <= ? ORDER BY date DESC, id DESC LIMIT ?`;

/** Open expenses by words or exact amount, between dates; newest first. Nothing typed: the latest ones. */
export function search(db, { q = "", from = "", to = "" } = {}) {
  const amount = amountOf(q), typed = amount === null ? plain(String(q ?? "").slice(0, 60)).split(" ").filter(Boolean).slice(0, 6) : [];
  // fixed text: a filter that is not used gets a value that matches everything
  const values = [amount, amount, amount, ...Array.from({ length: 6 }, (_, i) => `%${typed[i] ?? ""}%`), DATE.test(from) ? from : "", DATE.test(to) ? to : "9999-12-31", SEARCH_MAX];
  const rows = db.prepare(SEARCH_SQL).all(...values);
  const total = Number(rows[0]?.found ?? 0);
  return { total, items: rows.map(expense) };
}

const employerPayment = (db, id) => {
  const r = db.prepare("SELECT id, account, seq, name, ultimateName, amount, kind FROM tx WHERE id = ?").get(Number(id) || 0);
  if (!r) throw fail(404, "Not found");
  if (!(Number(r.amount) > 0) || r.kind === "transfer" || !isEmployer(r)) throw fail(400, "Not a payment from your employer", "pair");
  return r;
};

/** Links one payment to several expenses. Every expense is checked first; one that no longer fits is counted as skipped. */
export function linkExpenses(db, { inId, outIds, confidence }) {
  employerPayment(db, inId);
  const ids = [...new Set((Array.isArray(outIds) ? outIds : []).map(Number))].slice(0, 20);
  const isExpense = db.prepare("SELECT 1 FROM tx WHERE id = ? AND amount < 0 AND kind = 'expense'");
  if (!ids.length || ids.some((i) => !Number.isSafeInteger(i) || !isExpense.get(i))) throw fail(400, "Choose an expense", "pair");
  let cents = 0, made = 0;
  for (const outId of ids) {
    // when the payment is used up, what was linked stays and the rest is reported
    try { cents += link(db, { inId, outId, confidence }).cents; made++; }
    catch (e) { if (!made || e.code !== "over") throw e; }
  }
  return { ok: true, made, skipped: ids.length - made, cents };
}

/** "salary" or "irregular" (the owner's word about the kind of payment), "real" (keep as income) or "" (undo these). */
export function mark(db, { id, state }) {
  const r = employerPayment(db, id);
  if (!["salary", "irregular", "real", ""].includes(state)) throw fail(400, "Unknown mark");
  return transaction(db, () => {
    const notBack = "payback_no WHERE inAccount = ? AND inSeq = ? AND outAccount = '' AND outSeq = ''";
    if (state === "salary" || state === "irregular") db.prepare("INSERT INTO employer_mark(account, seq, state) VALUES (?, ?, ?) ON CONFLICT(account, seq) DO UPDATE SET state = excluded.state").run(r.account, r.seq, state);
    if (state === "real") db.prepare("INSERT OR IGNORE INTO payback_no(inAccount, inSeq, outAccount, outSeq) VALUES (?, ?, '', '')").run(r.account, r.seq);
    else db.prepare("DELETE FROM " + notBack).run(r.account, r.seq);
    if (state === "") db.prepare("DELETE FROM employer_mark WHERE account = ? AND seq = ?").run(r.account, r.seq);
    return { ok: true };
  });
}

/** Links every open irregular payment that has exactly one certain expense. Only ever on the owner's button. */
export function linkSure(db) {
  const all = payments(db), no = rejected(db);
  let linked = 0;
  for (const p of all.filter((x) => x.status === "open")) {
    const s = suggestion(p, all, openExpenses(db), no, habits(db));
    if (!s.sure) continue;
    link(db, { inId: p.row.id, outId: s.options[0].parts[0].id, confidence: s.options[0].score });
    linked++;
  }
  return { ok: true, linked };
}
