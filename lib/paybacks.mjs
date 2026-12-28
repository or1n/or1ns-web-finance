// Reimbursements and shared expenses: which incoming payment pays back which outgoing one, for how much. Links are stored by
// account and sequence number, so importing the same export again (or after taking an import back) keeps them. Integer cents.
import { CATEGORY_IDS } from "../js/categories.mjs";
import { plain } from "./classify.mjs";
import { transaction } from "./db.mjs";
import { daysBetween, HIGH_AT, isRequest, LOOK_AHEAD, payerKey, SUGGEST_AT, scorePair } from "./match.mjs";
import { own } from "./own.mjs";

const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
const FIELDS = "id, account, seq, date, amount, currency, code, name, ultimateName, description, search, category, kind, rule, merchant, mkey, sub, paidBack, usedBack";

const txById = (db, id) => {
  const r = db.prepare(`SELECT ${cols()} FROM tx_net WHERE id = ?`).get(Number(id) || 0);
  if (!r) throw fail(404, "Not found");
  return r;
};
const cols = () => FIELDS;
const incoming = (r) => r.amount > 0 && r.kind !== "transfer";
const outgoing = (r) => r.amount < 0 && r.kind === "expense";
const openIn = (r) => r.amount - r.usedBack;
const openOut = (r) => -r.amount - r.paidBack;

/** Money meant for a goal of your own (words from rules.json): it stays yours to spend, it pays nothing back. */
export const isOwnGoal = (r) => !!own.goalRe?.test(plain(`${r.name ?? ""} ${r.description ?? ""}`));

/** Money that looks sent by a person to settle something: a payment request, or a plain transfer that is not pay or a shop refund. */
export function looksLikePayback(r) {
  if (!incoming(r) || isOwnGoal(r)) return false;
  if (isRequest(r)) return true;
  return ["cb", "tb", "bg"].includes(r.code) && (r.category === "otherIncome" || r.rule === "incoming" || r.rule === "refundSeen");
}

// ---- links ----

/** Stores one link inside the caller's transaction, never more than either side still has open. Returns the cents stored. */
function addLink(db, inRow, outRow, cents, source, confidence) {
  if (!incoming(inRow) || !outgoing(outRow)) throw fail(400, "A payback links money received to money paid", "pair");
  // what was linked to rows that are gone (an import taken back) gives way to what is linked now
  db.prepare("DELETE FROM paybacks WHERE ((inAccount = ? AND inSeq = ?) OR (outAccount = ? AND outSeq = ?)) AND NOT (EXISTS (SELECT 1 FROM tx i WHERE i.account = inAccount AND i.seq = inSeq AND i.kind <> 'transfer') AND EXISTS (SELECT 1 FROM tx o WHERE o.account = outAccount AND o.seq = outSeq AND o.kind <> 'transfer'))").run(inRow.account, inRow.seq, outRow.account, outRow.seq);
  const [i, o] = [txById(db, inRow.id), txById(db, outRow.id)];
  const have = db.prepare("SELECT cents FROM paybacks WHERE inAccount = ? AND inSeq = ? AND outAccount = ? AND outSeq = ?").get(i.account, i.seq, o.account, o.seq);
  const room = Math.min(openIn(i), openOut(o)) + Number(have?.cents ?? 0);
  const want = cents === undefined || cents === null ? room : Number(cents);
  if (!Number.isSafeInteger(want) || want <= 0 || want > room) throw fail(409, "That is more than is left to allocate", "over");
  db.prepare("INSERT INTO paybacks(inAccount, inSeq, outAccount, outSeq, cents, source, confidence, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(inAccount, inSeq, outAccount, outSeq) DO UPDATE SET cents = excluded.cents, source = excluded.source, confidence = excluded.confidence")
    .run(i.account, i.seq, o.account, o.seq, want, source, confidence, new Date().toISOString());
  db.prepare("DELETE FROM payback_no WHERE inAccount = ? AND inSeq = ? AND outAccount IN (?, '') AND outSeq IN (?, '')").run(i.account, i.seq, o.account, o.seq);
  return want;
}

/** @param {any} db @param {{ inId: any, outId: any, cents?: any, confidence?: any }} o */
export function link(db, { inId, outId, cents, confidence }) {
  const i = txById(db, inId), o = txById(db, outId);
  return transaction(db, () => ({ ok: true, cents: addLink(db, i, o, cents, confidence ? "suggest" : "manual", Number(confidence) || 100) }));
}

/** Removes a link and remembers the pair as wrong, so nothing puts it back by itself. */
export function unlink(db, { inId, outId }) {
  const i = txById(db, inId), o = txById(db, outId);
  return transaction(db, () => {
    const removed = Number(db.prepare("DELETE FROM paybacks WHERE inAccount = ? AND inSeq = ? AND outAccount = ? AND outSeq = ?").run(i.account, i.seq, o.account, o.seq).changes);
    db.prepare("INSERT OR IGNORE INTO payback_no(inAccount, inSeq, outAccount, outSeq) VALUES (?, ?, ?, ?)").run(i.account, i.seq, o.account, o.seq);
    return { ok: true, removed };
  });
}

/** "Not this one" (with outId) or "not a payback at all" (without). */
export function reject(db, { inId, outId }) {
  const i = txById(db, inId), o = outId ? txById(db, outId) : { account: "", seq: "" };
  db.prepare("INSERT OR IGNORE INTO payback_no(inAccount, inSeq, outAccount, outSeq) VALUES (?, ?, ?, ?)").run(i.account, i.seq, o.account, o.seq);
  return { ok: true };
}

/** What the owner expects to get back on an expense (their friends' part). 0 removes it. */
export function setExpected(db, { id, cents }) {
  const o = txById(db, id);
  if (!outgoing(o)) throw fail(400, "Only money paid can be expected back", "pair");
  const want = Number(cents) || 0;
  if (!Number.isSafeInteger(want) || want < 0 || want > -o.amount) throw fail(400, "More than was paid", "over");
  if (!want) db.prepare("DELETE FROM payback_expect WHERE account = ? AND seq = ?").run(o.account, o.seq);
  else db.prepare("INSERT INTO payback_expect(account, seq, cents) VALUES (?, ?, ?) ON CONFLICT(account, seq) DO UPDATE SET cents = excluded.cents").run(o.account, o.seq, want);
  return { ok: true };
}

// ---- reading ----

const brief = (r) => ({ id: r.id, date: r.date, amount: r.amount, currency: r.currency, merchant: r.merchant || r.name || r.code, description: String(r.description).slice(0, 140), category: r.category, paidBack: r.paidBack, usedBack: r.usedBack });

const noSet = (db) => new Set(db.prepare("SELECT inAccount || ' ' || inSeq || ' ' || outAccount || ' ' || outSeq AS k FROM payback_no").all().map((r) => String(r.k)));
const key = (i, o) => `${i.account} ${i.seq} ${o ? `${o.account} ${o.seq}` : " "}`;

/** Per payer: the shops and categories of the expenses they paid back before (what the owner confirmed teaches the matcher). */
function learned(db) {
  const out = new Map();
  for (const r of db.prepare("SELECT i.name, i.ultimateName, o.mkey, o.category FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq").all()) {
    const who = payerKey(r);
    if (!who) continue;
    const m = out.get(who) ?? { merchants: new Set(), categories: new Set() };
    m.merchants.add(r.mkey); m.categories.add(r.category); out.set(who, m);
  }
  return out;
}

const openExpenses = (db) => db.prepare(`SELECT ${cols()} FROM tx_net WHERE amount < 0 AND kind = 'expense' AND -amount > paidBack ORDER BY date, id`).all();
const openIncoming = (db) => db.prepare(`SELECT ${cols()} FROM tx_net WHERE amount > 0 AND kind <> 'transfer' AND amount > usedBack ORDER BY date DESC, id DESC`).all().filter(looksLikePayback);

/** The expenses (dates sorted) inside the window around one incoming payment. */
function around(list, date, back, ahead) {
  let lo = 0, hi = list.length;
  const from = new Date(Date.parse(date) - back * 864e5).toISOString().slice(0, 10), to = new Date(Date.parse(date) + ahead * 864e5).toISOString().slice(0, 10);
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].date < from) lo = mid + 1; else hi = mid; }
  const out = [];
  for (let k = lo; k < list.length && list[k].date <= to; k++) out.push(list[k]);
  return out;
}

const groupRules = (db) => db.prepare("SELECT id, name, mkey, merchant, weekday, words, days, maxCents, auto FROM payback_rules ORDER BY id").all();
const wordList = (text) => String(text ?? "").split(",").map((w) => plain(w)).filter(Boolean);
const hasWord = (row, list) => { const hay = ` ${row.search} `; return list.some((w) => hay.includes(w)); };

/**
 * The expense a repeating group buy rule gives this incoming payment: the latest payment to the rule's shop on or before its
 * date, inside the rule's days. Without words, only payment requests (or people who paid under this rule before) count.
 */
function ruleTarget(rule, row, byShop, payers) {
  const max = rule.maxCents || Infinity;
  if (openIn(row) > max) return null;
  const list = wordList(rule.words);
  if (list.length ? !hasWord(row, list) : !(isRequest(row) || payers.has(payerKey(row)))) return null;
  const near = around(byShop.get(rule.mkey) ?? [], row.date, rule.days, 0).filter((o) => (rule.weekday < 0 || new Date(o.date + "T00:00:00Z").getUTCDay() === rule.weekday) && openOut(o) >= openIn(row));
  return near.at(-1) ?? null;
}
const groupByShop = (rows) => rows.reduce((m, r) => m.set(r.mkey, [...(m.get(r.mkey) ?? []), r]), new Map());
const rulePayers = (db, id) => new Set(db.prepare("SELECT i.name, i.ultimateName FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq WHERE p.source = ?").all("rule:" + id).map(payerKey).filter(Boolean));

/** Up to three expenses per unallocated incoming payment, best first; group rules win over the general score. */
export function suggestions(db) {
  // paying someone else's request is not paying in advance: such a payment is linked by hand only
  const no = noSet(db), know = learned(db), expenses = openExpenses(db).filter((e) => !isRequest(e)), rules = groupRules(db);
  const byShop = groupByShop(expenses), payers = new Map(rules.map((r) => [r.id, rulePayers(db, r.id)]));
  const out = [];
  for (const row of openIncoming(db)) {
    if (no.has(key(row))) continue;
    const found = new Map();
    for (const rule of rules) {
      const o = ruleTarget(rule, row, byShop, payers.get(rule.id));
      if (o && !no.has(key(row, o))) found.set(o.id, { out: o, score: 85, cents: Math.min(openIn(row), openOut(o)), reasons: ["rule"] });
    }
    for (const o of around(expenses, row.date, 45, LOOK_AHEAD)) {
      if (found.has(o.id) || no.has(key(row, o))) continue;
      const s = scorePair(row, o, { open: openIn(row), learned: know });
      if (s && s.score >= SUGGEST_AT) found.set(o.id, { out: o, ...s });
    }
    if (found.size) out.push({ in: row, options: [...found.values()].sort((a, b) => b.score - a.score || Math.abs(daysBetween(a.out.date, row.date)) - Math.abs(daysBetween(b.out.date, row.date))).slice(0, 3) });
  }
  return out;
}

export function suggestPage(db, { page = 0, size = 20 } = {}) {
  const all = suggestions(db), limit = Math.min(Math.max(Number(size) || 20, 1), 50);
  const offset = Math.min(Math.max(Math.trunc(Number(page) || 0), 0), Math.max(Math.ceil(all.length / limit) - 1, 0)) * limit;
  return { total: all.length, high: all.filter((s) => s.options[0].score >= HIGH_AT).length, open: openIncoming(db).length, page: offset / limit, size: limit,
    items: all.slice(offset, offset + limit).map((s) => ({ in: brief(s.in), options: s.options.map((o) => ({ out: brief(o.out), score: o.score, cents: o.cents, reasons: o.reasons })) })) };
}

/** Everything about one transaction's paybacks: what is linked, what could be, and what is expected. */
export function forTx(db, { id, q }) {
  const row = txById(db, id), side = outgoing(row) ? "out" : incoming(row) ? "in" : "";
  if (!side) return { side, linked: [], candidates: [], expected: 0, open: 0 };
  const linked = (side === "out"
    ? db.prepare("SELECT i.id, p.cents, p.source FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq WHERE p.outAccount = ? AND p.outSeq = ? ORDER BY i.date, i.id")
    : db.prepare("SELECT o.id, p.cents, p.source FROM paybacks p JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq WHERE p.inAccount = ? AND p.inSeq = ? ORDER BY o.date, o.id"))
    .all(row.account, row.seq).map((l) => ({ ...brief(txById(db, l.id)), cents: l.cents, source: String(l.source).split(":")[0] }));
  const open = side === "out" ? openOut(row) : openIn(row);
  const word = plain(String(q ?? "").slice(0, 60)), taken = new Set(linked.map((l) => l.id)), know = learned(db);
  // the other side: inside the window, or anything that holds the searched words
  const pool = side === "out" ? openIncoming(db) : openExpenses(db);
  const candidates = pool.filter((r) => !taken.has(r.id) && (word ? r.search.includes(word) : (side === "out" ? daysBetween(row.date, r.date) : daysBetween(r.date, row.date)) >= -LOOK_AHEAD && Math.abs(daysBetween(r.date, row.date)) <= 45))
    .map((r) => {
      const [i, o] = side === "out" ? [r, row] : [row, r];
      const s = open > 0 ? scorePair(i, o, { open: openIn(i), learned: know }) : null;
      return { ...brief(r), score: s?.score ?? 0, cents: Math.max(Math.min(openIn(i), openOut(o)), 0) };
    })
    .filter((c) => c.cents > 0)
    .sort((a, b) => b.score - a.score || Math.abs(daysBetween(a.date, row.date)) - Math.abs(daysBetween(b.date, row.date))).slice(0, 12);
  const expected = side === "out" ? Number(db.prepare("SELECT cents FROM payback_expect WHERE account = ? AND seq = ?").get(row.account, row.seq)?.cents ?? 0) : 0;
  return { side, id: row.id, open, gross: Math.abs(row.amount), linked, candidates, expected };
}

// ---- rules for repeating group buys ----

export function saveRule(db, r = {}) {
  const o = txById(db, r.outId);
  if (!outgoing(o) || !o.mkey) throw fail(400, "Choose a payment to a shop", "pair");
  const weekday = Number.isInteger(r.weekday) && r.weekday >= 0 && r.weekday <= 6 ? r.weekday : -1;
  const days = Math.min(Math.max(Math.trunc(Number(r.days)) || 7, 1), 45);
  const max = Math.max(Math.trunc(Number(r.maxCents)) || 0, 0);
  db.prepare("INSERT INTO payback_rules(name, mkey, merchant, weekday, words, days, maxCents, auto) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(String(r.name || o.merchant).slice(0, 60), o.mkey, o.merchant, weekday, String(r.words ?? "").slice(0, 120), days, max, r.auto ? 1 : 0);
  return { ok: true, ...autoMatch(db) };
}
export function deleteRule(db, { id }) {
  return { ok: true, removed: Number(db.prepare("DELETE FROM payback_rules WHERE id = ?").run(Number(id) || 0).changes) };
}

// ---- shared recurring costs ----

const shares = (db) => db.prepare("SELECT id, name, mkey, merchant, since, cents, day FROM payback_shares ORDER BY id").all()
  .map((s) => ({ ...s, people: db.prepare("SELECT name, cents, match FROM payback_people WHERE shareId = ? ORDER BY rowid").all(s.id) }));

export function saveShare(db, s = {}) {
  const o = txById(db, s.outId);
  if (!outgoing(o) || !o.mkey) throw fail(400, "Choose a payment to a shop", "pair");
  const people = (Array.isArray(s.people) ? s.people : []).slice(0, 20)
    .map((p) => ({ name: String(p?.name ?? "").trim().slice(0, 40), cents: Math.trunc(Number(p?.cents)) || 0, match: String(p?.match ?? "").trim().slice(0, 80) }))
    .filter((p) => p.name && p.cents > 0);
  if (!people.length) throw fail(400, "Add at least one person with an amount", "people");
  const since = /^\d{4}-\d{2}-\d{2}$/.test(s.since) ? s.since : o.date;
  transaction(db, () => {
    const id = Number(db.prepare("INSERT INTO payback_shares(name, mkey, merchant, since, cents, day) VALUES (?, ?, ?, ?, ?, ?)").run(String(s.name || o.merchant).slice(0, 60), o.mkey, o.merchant, since, -o.amount, Number(o.date.slice(8, 10))).lastInsertRowid);
    const add = db.prepare("INSERT INTO payback_people(shareId, name, cents, match) VALUES (?, ?, ?, ?)");
    for (const p of people) add.run(id, p.name, p.cents, p.match || p.name);
  });
  return { ok: true, ...autoMatch(db) };
}
export function deleteShare(db, { id }) {
  return transaction(db, () => {
    db.prepare("DELETE FROM payback_people WHERE shareId = ?").run(Number(id) || 0);
    return { ok: true, removed: Number(db.prepare("DELETE FROM payback_shares WHERE id = ?").run(Number(id) || 0).changes) };
  });
}

/**
 * The payments one shared cost covers. A payee that also takes other payments (a payment service) is kept apart by price
 * (20 % either way) and day of the month (3 days either way), one per month: the one closest to the price.
 */
function chargesOf(db, s) {
  const rows = db.prepare(`SELECT ${cols()} FROM tx_net WHERE mkey = ? AND date >= ? AND amount < 0 AND kind = 'expense' ORDER BY date, id`).all(s.mkey, s.since);
  if (!s.cents) return rows;
  const off = (r) => Math.abs(-r.amount - s.cents), months = new Map();
  for (const r of rows) {
    const apart = Math.abs(Number(r.date.slice(8, 10)) - s.day), month = r.date.slice(0, 7);
    if (off(r) > s.cents * 0.2 || Math.min(apart, 30 - apart) > 3) continue;
    if (!months.has(month) || off(r) < off(months.get(month))) months.set(month, r);
  }
  return [...months.values()];
}

/**
 * A shared cost: each person's incoming payments go to the charge they are closest to, their share at most per charge. A payment
 * of several shares at once (paid ahead or in arrears) covers as many charges.
 */
function matchShare(db, s, no) {
  let made = 0;
  const money = db.prepare(`SELECT ${cols()} FROM tx_net WHERE amount > 0 AND kind <> 'transfer' AND amount > usedBack ORDER BY date, id`).all();
  const got = db.prepare("SELECT coalesce(sum(p.cents), 0) AS c FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq WHERE p.outAccount = ? AND p.outSeq = ? AND p.source = ?");
  const charges = chargesOf(db, s);
  s.people.forEach((person, index) => {
    const match = wordList(person.match), source = `share:${s.id}:${index}`;
    const mine = money.filter((r) => hasWord(r, match));
    for (const row of mine) {
      const times = Math.min(Math.max(Math.floor(row.amount / person.cents), 1), 12);
      // only amounts that are about a share (or a few of them): other money from the same person is something else
      if (Math.abs(row.amount - times * person.cents) > Math.max(10, person.cents * 0.1)) continue;
      const near = charges.filter((c) => Math.abs(daysBetween(c.date, row.date)) <= 31 * times + 14).sort((a, b) => Math.abs(daysBetween(a.date, row.date)) - Math.abs(daysBetween(b.date, row.date)));
      for (const charge of near) {
        const i = txById(db, row.id), o = txById(db, charge.id);
        const want = Math.min(openIn(i), openOut(o), person.cents - Number(got.get(o.account, o.seq, source).c));
        if (want <= 0 || no.has(key(i, o)) || no.has(key(i))) continue;
        addLink(db, i, o, want, source, 90);
        made++;
      }
    }
  });
  return made;
}

/** Links what the owner's rules are sure about: shared costs, and group buy rules set to link by themselves. */
export function autoMatch(db) {
  return transaction(db, () => {
    const no = noSet(db);
    let linked = 0;
    for (const s of shares(db)) linked += matchShare(db, s, no);
    for (const rule of groupRules(db).filter((r) => r.auto)) {
      const payers = rulePayers(db, rule.id);
      for (const row of openIncoming(db).reverse()) {
        if (no.has(key(row))) continue;
        const o = ruleTarget(rule, row, groupByShop(openExpenses(db).filter((e) => e.mkey === rule.mkey)), payers);
        if (!o || no.has(key(row, o))) continue;
        addLink(db, row, o, Math.min(openIn(row), openOut(o)), "rule:" + rule.id, 85);
        linked++;
      }
    }
    return { linked };
  });
}

// ---- what is still owed ----

/** Per shared cost, per month: who paid and who has not. Newest first. */
function shareStatus(db, s) {
  const got = db.prepare("SELECT coalesce(sum(cents), 0) AS c FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq WHERE p.outAccount = ? AND p.outSeq = ? AND (p.source = ? OR (p.source IN ('manual', 'suggest') AND i.search LIKE ?))");
  const periods = chargesOf(db, s).map((c) => ({ id: c.id, date: c.date, amount: -c.amount, people: s.people.map((person, index) => {
    const paid = Number(got.get(c.account, c.seq, `share:${s.id}:${index}`, `%${wordList(person.match)[0] ?? ""}%`).c);
    return { name: person.name, expected: person.cents, paid };
  }) }));
  const owed = s.people.map((person, index) => ({ name: person.name, cents: periods.reduce((t, p) => t + Math.max(p.people[index].expected - p.people[index].paid, 0), 0) }));
  return { id: s.id, name: s.name, merchant: s.merchant, since: s.since, people: s.people, owed, total: owed.reduce((t, o) => t + o.cents, 0), periods: periods.reverse().slice(0, 24) };
}

export function owed(db) {
  const sharedCosts = shares(db).map((s) => shareStatus(db, s));
  const expected = db.prepare("SELECT t.id, t.date, t.merchant, t.category, t.paidBack, e.cents FROM payback_expect e JOIN tx_net t ON t.account = e.account AND t.seq = e.seq WHERE e.cents > t.paidBack ORDER BY t.date DESC LIMIT 200").all()
    .map((r) => ({ id: r.id, date: r.date, merchant: r.merchant, category: CATEGORY_IDS.has(r.category) ? r.category : "uncategorised", expected: r.cents, paid: r.paidBack, open: Number(r.cents) - Number(r.paidBack) }));
  return { shares: sharedCosts, expected, total: sharedCosts.reduce((t, s) => t + s.total, 0) + expected.reduce((t, e) => t + e.open, 0) };
}

export function rulesAndLinks(db, { page = 0, size = 30 } = {}) {
  const limit = Math.min(Math.max(Number(size) || 30, 1), 100), offset = Math.max(Math.trunc(Number(page) || 0), 0) * limit;
  const links = db.prepare(`SELECT i.id AS inId, o.id AS outId, i.date AS inDate, i.merchant AS payer, o.date AS outDate, o.merchant AS shop, p.cents, p.source FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq AND i.kind <> 'transfer' JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq AND o.kind <> 'transfer' ORDER BY i.date DESC, i.id DESC LIMIT ${limit} OFFSET ?`).all(offset)
    .map((l) => ({ ...l, source: String(l.source).split(":")[0] }));
  const n = Number(db.prepare("SELECT count(*) AS n FROM paybacks p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq AND i.kind <> 'transfer' JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq AND o.kind <> 'transfer'").get().n);
  return { rules: groupRules(db), shares: shares(db), links, total: n, page: offset / limit, size: limit };
}
