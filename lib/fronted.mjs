// Money fronted for others: a payment (or a part of it) made for a person. It is neither the owner's cost nor, when it comes
// back, income. Stored by account and sequence number, like paybacks, so a new import keeps it. Integer cents.

import { plain } from "./classify.mjs";
import { transaction } from "./db.mjs";
import { isOwnGoal, link, looksLikePayback, suggestions } from "./paybacks.mjs";

const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
const cols = "id, account, seq, date, amount, currency, code, name, ultimateName, description, search, category, kind, rule, merchant, counterIban, mkey, paidBack, usedBack";

const txById = (db, id) => {
  const r = db.prepare(`SELECT ${cols} FROM tx_net WHERE id = ?`).get(Number(id) || 0);
  if (!r) throw fail(404, "Not found");
  return r;
};
// money lent is moved money, but it is still paid for somebody and comes back from them
const paidOut = (r) => r.amount < 0 && (r.kind === "expense" || r.category === "lent");
const cameIn = (r) => r.amount > 0 && (r.kind !== "transfer" || r.category === "lent");
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
const keyOf = (name) => plain(name);

/** The person a payment seems to come from: named in the request's own text, else the counter party. */
export function personGuess(row) {
  const text = String(row.description ?? "");
  const found = /\bVan ([^,]{2,60}), ?NL\d/.exec(text) ?? /^NL\d\d[A-Z]{4}\d+:([^:]{2,60}):/.exec(text);
  const name = found ? found[1] : String(row.name || row.merchant || "");
  return cleanName(name.replace(/\b(via (tikkie|.*betaalverzoek)|hr|mw|mevr|dhr)\b/gi, " "));
}

/**
 * Says that (part of) a payment was made for somebody. Without an amount: all that is not yet for somebody else. Zero removes.
 * @param {any} db @param {{ id: any, person: any, cents?: any, note?: any }} o
 */
export function setFronted(db, { id, person, cents, note }) {
  const o = txById(db, id), name = cleanName(person);
  if (!paidOut(o)) throw fail(400, "Only money paid can be fronted", "pair");
  if (!name) throw fail(400, "Name a person", "people");
  const rows = db.prepare("SELECT person, cents FROM fronted WHERE account = ? AND seq = ?").all(o.account, o.seq);
  const same = rows.find((r) => keyOf(r.person) === keyOf(name));
  const room = -o.amount - rows.filter((r) => r !== same).reduce((t, r) => t + Number(r.cents), 0);
  const want = cents === undefined || cents === null || cents === "" ? room : Number(cents);
  if (want === 0 && same) {
    db.prepare("DELETE FROM fronted WHERE account = ? AND seq = ? AND person = ?").run(o.account, o.seq, same.person);
    return { ok: true, cents: 0 };
  }
  if (!Number.isSafeInteger(want) || want <= 0 || want > room) throw fail(409, "That is more than was paid", "over");
  db.prepare("INSERT INTO fronted(account, seq, person, cents, note) VALUES (?, ?, ?, ?, ?) ON CONFLICT(account, seq, person) DO UPDATE SET cents = excluded.cents, note = excluded.note")
    .run(o.account, o.seq, String(same?.person ?? name), want, String(note ?? "").slice(0, 160));
  return { ok: true, cents: want };
}

/** Marks what came back outside the bank (or could not be found there). Without an amount: all of it; 0 takes it back. */
export function repaidByHand(db, { id, cents }) {
  const r = db.prepare("SELECT rowid AS id, cents FROM fronted WHERE rowid = ?").get(Number(id) || 0);
  if (!r) throw fail(404, "Not found");
  const want = cents === undefined || cents === null || cents === "" ? Number(r.cents) : Number(cents);
  if (!Number.isSafeInteger(want) || want < 0 || want > Number(r.cents)) throw fail(409, "That is more than was fronted", "over");
  db.prepare("UPDATE fronted SET hand = ? WHERE rowid = ?").run(want, Number(r.id));
  return { ok: true };
}

/**
 * Assigns money received to a person and, when given, to the payment it repays.
 * @param {any} db @param {{ inId: any, person: any, outId?: any }} o
 */
export function assign(db, { inId, person, outId }) {
  const i = txById(db, inId), name = cleanName(person);
  if (!cameIn(i)) throw fail(400, "Only money received can be assigned", "pair");
  if (!name) throw fail(400, "Name a person", "people");
  let cents = i.amount;
  if (outId) {
    const o = txById(db, outId);
    if (!paidOut(o)) throw fail(400, "Only money paid can be fronted", "pair");
    const have = db.prepare("SELECT person, cents FROM fronted WHERE account = ? AND seq = ?").all(o.account, o.seq);
    let mine = have.find((r) => keyOf(r.person) === keyOf(name));
    if (!mine) mine = { person: name, cents: setFronted(db, { id: o.id, person: name, cents: Math.min(i.amount, -o.amount - have.reduce((t, r) => t + Number(r.cents), 0)) }).cents };
    cents = Math.min(i.amount, Number(mine.cents));
    const already = db.prepare("SELECT cents FROM paybacks WHERE inAccount = ? AND inSeq = ? AND outAccount = ? AND outSeq = ?").get(i.account, i.seq, o.account, o.seq);
    if (!already && o.kind === "expense" && i.kind !== "transfer" && i.amount > i.usedBack && -o.amount > o.paidBack) link(db, { inId: i.id, outId: o.id, cents: Math.min(cents, i.amount - i.usedBack, -o.amount - o.paidBack) });
  }
  db.prepare("INSERT INTO fronted_in(account, seq, person, cents) VALUES (?, ?, ?, ?) ON CONFLICT(account, seq) DO UPDATE SET person = excluded.person, cents = excluded.cents").run(i.account, i.seq, name, cents);
  return { ok: true, cents };
}

/** Takes an assignment back, with the link it made to a payment for that person. */
export function unassign(db, { inId }) {
  const i = txById(db, inId);
  return transaction(db, () => {
    const had = db.prepare("SELECT person FROM fronted_in WHERE account = ? AND seq = ?").get(i.account, i.seq);
    if (!had) return { ok: true, removed: 0 };
    db.prepare("DELETE FROM paybacks WHERE inAccount = ? AND inSeq = ? AND EXISTS (SELECT 1 FROM fronted f WHERE f.account = outAccount AND f.seq = outSeq AND f.person = ?)").run(i.account, i.seq, had.person);
    db.prepare("DELETE FROM fronted_in WHERE account = ? AND seq = ?").run(i.account, i.seq);
    return { ok: true, removed: 1 };
  });
}

/** Per person: what was fronted or lent, what came back and what is still open. */
export function people(db) {
  const by = new Map();
  const person = (name) => {
    let p = by.get(keyOf(name));
    if (!p) by.set(keyOf(name), p = { name, fronted: 0, repaid: 0, items: [], received: [] });
    return p;
  };
  const records = db.prepare("SELECT f.rowid AS id, f.person, f.cents, f.hand, f.note, t.id AS txId, t.date, t.merchant, (SELECT count(*) FROM fronted o WHERE o.account = f.account AND o.seq = f.seq) AS shared, coalesce((SELECT sum(p.cents) FROM paybacks p WHERE p.outAccount = f.account AND p.outSeq = f.seq AND NOT EXISTS (SELECT 1 FROM fronted_in a WHERE a.account = p.inAccount AND a.seq = p.inSeq)), 0) AS linked FROM fronted f JOIN tx t ON t.account = f.account AND t.seq = f.seq ORDER BY t.date DESC, t.id DESC").all();
  for (const r of records) {
    const p = person(String(r.person));
    // a link says nothing about who paid when the payment was for several people
    const linked = Number(r.shared) === 1 ? Math.min(Number(r.linked), Number(r.cents) - Number(r.hand)) : 0;
    p.fronted += Number(r.cents); p.repaid += Number(r.hand) + linked;
    p.items.push({ id: Number(r.id), txId: Number(r.txId), date: String(r.date), merchant: String(r.merchant), note: String(r.note), cents: Number(r.cents), byHand: Number(r.hand), linked });
  }
  // money lent that was not put under a name is shown under the name of the other side
  const lent = db.prepare("SELECT t.id, t.date, t.amount, t.merchant, t.mkey FROM tx t WHERE t.category = 'lent' AND NOT EXISTS (SELECT 1 FROM fronted f WHERE f.account = t.account AND f.seq = t.seq) AND NOT EXISTS (SELECT 1 FROM fronted_in a WHERE a.account = t.account AND a.seq = t.seq) ORDER BY t.date, t.id").all();
  for (const r of lent) {
    const p = person(String(r.merchant)), cents = Math.abs(Number(r.amount));
    if (Number(r.amount) > 0) p.repaid += cents;
    else { p.fronted += cents; p.items.push({ id: 0, txId: Number(r.id), date: String(r.date), merchant: String(r.merchant), note: "", cents, byHand: 0, linked: 0 }); }
  }
  for (const r of db.prepare("SELECT a.person, a.cents, t.id, t.date, t.merchant, t.description FROM fronted_in a JOIN tx t ON t.account = a.account AND t.seq = a.seq ORDER BY t.date DESC, t.id DESC").all()) {
    const p = person(String(r.person));
    p.repaid += Number(r.cents);
    p.received.push({ txId: Number(r.id), date: String(r.date), merchant: String(r.merchant), description: String(r.description).slice(0, 140), cents: Number(r.cents) });
  }
  const list = [...by.values()].map((p) => ({ ...p, open: Math.max(p.fronted - p.repaid, 0), more: Math.max(p.repaid - p.fronted, 0), items: p.items.slice(0, 50), received: p.received.slice(0, 50), itemsTotal: p.items.length, receivedTotal: p.received.length }))
    .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  return { people: list.slice(0, 200), peopleTotal: list.length, fronted: list.reduce((t, p) => t + p.fronted, 0), open: list.reduce((t, p) => t + p.open, 0) };
}

const brief = (r) => ({ id: r.id, date: r.date, amount: r.amount, currency: r.currency, merchant: r.merchant || r.name || r.code, description: String(r.description).slice(0, 140) });

/**
 * Money received that looks sent by a person and has no name yet, newest first, with the payments it may repay. Only the
 * calendar year of the newest payment, unless q.older asks for the years before it too.
 */
export function incoming(db, { page = 0, size = 20, q = "" } = {}) {
  /** @type {any} */
  const asked = q && typeof q === "object" ? q : { words: q };
  const older = !!asked.older;
  const word = plain(String(asked.words ?? "").slice(0, 60));
  const from = older ? "" : `${String(db.prepare("SELECT max(date) AS d FROM tx").get().d ?? "").slice(0, 4)}-01-01`;
  const rows = db.prepare(`SELECT ${cols} FROM tx_net t WHERE amount > 0 AND kind <> 'transfer' AND amount > usedBack AND date >= ? AND NOT EXISTS (SELECT 1 FROM fronted_in a WHERE a.account = t.account AND a.seq = t.seq) AND NOT EXISTS (SELECT 1 FROM payback_no n WHERE n.inAccount = t.account AND n.inSeq = t.seq AND n.outAccount = '') ORDER BY date DESC, id DESC`).all(from)
    .filter((r) => !isOwnGoal(r) && (looksLikePayback(r) || /\bpaypal\b/.test(plain(r.name))) && (!word || r.search.includes(word)));
  const limit = Math.min(Math.max(Math.trunc(Number(size)) || 20, 1), 50);
  const at = Math.min(Math.max(Math.trunc(Number(page)) || 0, 0), Math.max(Math.ceil(rows.length / limit) - 1, 0));
  // whoever paid from this account before keeps their name
  const known = new Map(db.prepare("SELECT t.counterIban AS iban, a.person FROM fronted_in a JOIN tx t ON t.account = a.account AND t.seq = a.seq WHERE t.counterIban <> ''").all().map((r) => [String(r.iban), String(r.person)]));
  const found = new Map(suggestions(db).map((s) => [s.in.id, s.options]));
  const items = rows.slice(at * limit, at * limit + limit).map((r) => {
    const guess = personGuess(r);
    // the bank's account of a request service stands for everybody, so only a named one is remembered
    const before = /tikkie|betaalverzoek/i.test(`${r.name} ${r.merchant}`) ? undefined : known.get(r.counterIban);
    return { ...brief(r), person: before ?? guess, options: (found.get(r.id) ?? []).map((o) => ({ ...brief(o.out), score: o.score })) };
  });
  const names = db.prepare("SELECT person FROM fronted UNION SELECT person FROM fronted_in ORDER BY 1 LIMIT 200").all().map((r) => String(r.person));
  return { older, since: from.slice(0, 4), total: rows.length, page: at, size: limit, items, names };
}
