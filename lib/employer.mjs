// Two things the totals must not mistake: costs your employer pays for, and money lent to someone.
// Which payees are financed is the owner's data (table financed). A reimbursement is a payback link, so totals leave it out.
import { transaction } from "./db.mjs";
import { findSums } from "./employer-match.mjs";
import { payments } from "./employer-pay.mjs";
import { daysBetween } from "./match.mjs";
import { own } from "./own.mjs";
import { link } from "./paybacks.mjs";

const fail = (status, message) => Object.assign(new Error(message), { status });
/** A reimbursement may come this long before (paid ahead) or after the cost. */
const AHEAD = 30, AFTER = 365;
const fits = (cost, money) => { const d = daysBetween(cost, money); return d >= -AHEAD && d <= AFTER; };

/** Says that the employer pays for this payee (by one of its payments), or takes that back. */
export function setFinanced(db, { id, on }) {
  const r = db.prepare("SELECT mkey, amount FROM tx WHERE id = ?").get(Number(id) || 0);
  if (!r) throw fail(404, "Not found");
  if (!(Number(r.amount) < 0) || !r.mkey) throw fail(400, "Choose a payment to a shop or school");
  db.prepare(on ? "INSERT OR IGNORE INTO financed(mkey) VALUES (?)" : "DELETE FROM financed WHERE mkey = ?").run(r.mkey);
  return { ok: true };
}

const costs = (db) => db.prepare("SELECT id, date, amount, merchant, paidBack FROM tx_net WHERE amount < 0 AND kind = 'expense' AND mkey IN (SELECT mkey FROM financed) ORDER BY date, id").all()
  .map((r) => ({ id: Number(r.id), date: String(r.date), merchant: String(r.merchant), cents: -Number(r.amount), back: Number(r.paidBack) }));

/** Each financed cost with what was paid, what came back and what is still the owner's own. */
export function financed(db) {
  const items = costs(db).map((c) => ({ id: c.id, date: c.date, merchant: c.merchant, paid: c.cents, reimbursed: c.back, net: c.cents - c.back,
    status: c.back >= c.cents ? "matched" : c.back > 0 ? "partly" : "expected" })).reverse();
  const sum = (k) => items.reduce((t, i) => t + i[k], 0);
  return { employer: own.employerName, items: items.slice(0, 500), paid: sum("paid"), reimbursed: sum("reimbursed"), net: sum("net") };
}

/**
 * Links the employer's money to financed costs, on exact amounts only: one payment for one cost, several payments that add up to a cost,
 * or one payment for several costs. Regular pay and travel declarations are never used. What does not fit stays "expected".
 */
export function matchFinanced(db) {
  const money = () => payments(db).filter((p) => p.open > 0 && p.status !== "salary" && p.row.category !== "travelClaim")
    .map((p) => ({ id: Number(p.row.id), date: String(p.row.date), cents: Number(p.open) })).reverse();
  const open = () => costs(db).filter((c) => c.back < c.cents).map((c) => ({ id: c.id, date: c.date, cents: c.cents - c.back }));
  const no = new Set(db.prepare("SELECT i.id || ' ' || o.id AS k FROM payback_no p JOIN tx i ON i.account = p.inAccount AND i.seq = p.inSeq JOIN tx o ON o.account = p.outAccount AND o.seq = p.outSeq").all().map((r) => String(r.k)));
  let linked = 0;
  const join = (m, c) => { link(db, { inId: m.id, outId: c.id, confidence: 80 }); linked++; };
  const may = (m, c) => fits(c.date, m.date) && !no.has(`${m.id} ${c.id}`);
  // one for one, oldest cost first, the payment closest after it
  for (const c of open()) {
    const same = money().filter((m) => m.cents === c.cents && may(m, c)).sort((a, b) => Math.abs(daysBetween(c.date, a.date)) - Math.abs(daysBetween(c.date, b.date)));
    if (same.length) join(same[0], c);
  }
  // only a single possible set counts: with two, the owner picks by hand
  for (const c of open()) {
    const sets = findSums(c.cents, money().filter((m) => may(m, c)).slice(0, 40));
    if (sets.length === 1) for (const m of sets[0]) join(m, c);
  }
  for (const m of money()) {
    const sets = findSums(m.cents, open().filter((c) => may(m, c)).slice(0, 40));
    if (sets.length === 1) for (const c of sets[0]) join(m, c);
  }
  return { ok: true, linked };
}

/** One person, however the bank spells them: the account number, else the name without spaces. */
const party = (r) => r.counterIban || String(r.mkey).replaceAll(" ", "");

/** Money lent, per person: lent, paid back and still open. Money both ways in the category "lent" counts. */
export function loans(db) {
  const by = new Map();
  for (const r of db.prepare("SELECT id, date, amount, merchant, mkey, counterIban FROM tx WHERE category = 'lent' ORDER BY date, id").all()) {
    const l = by.get(party(r)) ?? { id: Number(r.id), name: String(r.merchant), since: String(r.date), lent: 0, repaid: 0 };
    if (Number(r.amount) < 0) l.lent -= Number(r.amount); else l.repaid += Number(r.amount);
    by.set(party(r), l);
  }
  const items = [...by.values()].map((l) => ({ ...l, open: Math.max(l.lent - l.repaid, 0) })).sort((a, b) => b.open - a.open);
  return { items, open: items.reduce((t, l) => t + l.open, 0) };
}

export const summary = (db) => transaction(db, () => ({ financed: financed(db), loans: loans(db) }));
