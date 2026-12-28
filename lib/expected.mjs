// Expected fixed costs (rent, service costs, premiums, levies, energy) next to what the bank export shows was paid.
// The owner enters them, or confirms what the Documents archive suggests: nothing is stored or judged by itself. Integer cents.

import { fixedKey, recurring } from "./reports.mjs";

export const KINDS = ["rent", "service", "insurance", "levy", "energy", "deductible", "other"];
export const CADENCES = ["month", "quarter", "year", "once"];
const COST_CATEGORIES = new Set(["housing", "utilities", "insurance", "taxes"]);
const PER_MONTH = { month: 1, quarter: 3, year: 12 };
const MAX_ENTRIES = 300, DAY = 86400000;
const fail = (code, message = "Check the values") => Object.assign(new Error(message), { status: 400, code });

const addDays = (date, n) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
const near = (a, b) => Math.abs(a - b) < Math.max(50, a * 0.01);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;

/**
 * What was paid against one expected cost. `payments` are { date, cents } per day, oldest first; `newest` is the last date in
 * the bank data and `until` the end of the chosen period. A yearly cost may be paid in terms, so its year is added up. Pure.
 * @returns {{ status: "unlinked" | "unpaid" | "matches" | "differs" | "sofar" | "ended", paid: number, diff: number, date: string }}
 */
export function compare(e, payments, newest, until = "") {
  const out = (status, paid = 0, date = "") => ({ status, paid, diff: status === "differs" || status === "sofar" ? paid - e.cents : 0, date });
  if (!e.k) return out("unlinked");
  const end = [newest, until, e.toDate].filter(Boolean).sort()[0] ?? "";
  if (e.toDate && until && e.toDate < until && e.toDate < newest) return out("ended");
  if (e.cadence === "once") {
    const hit = payments.find((p) => near(e.cents, p.cents) && (!e.fromDate || p.date >= addDays(e.fromDate, -90)));
    return hit ? out("matches", hit.cents, hit.date) : out("unpaid");
  }
  if (e.cadence === "year") {
    const from = e.fromDate || addDays(end, -364), last = addDays(from, 364);
    const inYear = payments.filter((p) => p.date >= from && p.date <= last && p.date <= end);
    const paid = inYear.reduce((t, p) => t + p.cents, 0), date = inYear.at(-1)?.date ?? "";
    if (!inYear.length) return out("unpaid");
    if (near(e.cents, paid)) return out("matches", paid, date);
    return out(paid < e.cents && end < last ? "sofar" : "differs", paid, date);
  }
  const latest = payments.filter((p) => (!e.fromDate || p.date >= e.fromDate) && p.date <= end).at(-1);
  const grace = e.cadence === "quarter" ? 137 : 46;
  if (!latest || (Date.parse(end) - Date.parse(latest.date)) / DAY > grace) return out("unpaid");
  return out(near(e.cents, latest.cents) ? "matches" : "differs", latest.cents, latest.date);
}

/** Outgoing payments per fixed-cost key, one sum per day. */
function paymentsByKey(db) {
  const map = new Map();
  for (const r of db.prepare("SELECT mkey, merchant, date, amount FROM tx_net WHERE kind = 'expense' AND amount < 0 AND mkey <> '' ORDER BY date, id").all()) {
    const k = fixedKey(r), days = map.get(k) ?? [];
    const last = days.at(-1);
    if (last?.date === r.date) last.cents -= Number(r.amount);
    else days.push({ date: String(r.date), cents: -Number(r.amount) });
    map.set(k, days);
  }
  return map;
}

const entries = (db) => db.prepare("SELECT id, kind, payee, cents, cadence, fromDate, toDate, k, docKey, docTitle FROM expected ORDER BY kind, payee, id LIMIT ?").all(MAX_ENTRIES);

/**
 * Which entries count now, and what each linked payment should be. A later entry of the same kind replaces an earlier one
 * (a new rent letter); different kinds paid in one debit (rent and service costs) add up. Pure.
 */
export function together(list, end) {
  const series = (e) => `${e.k}|${e.cadence}`, started = (e) => !e.fromDate || e.fromDate <= end;
  const replaced = new Set(list.filter((e) => e.k && e.cadence !== "once" && list.some((o) => o.id !== e.id && series(o) === series(e) && o.kind === e.kind && started(o) && o.fromDate > e.fromDate)).map((e) => e.id));
  const sums = new Map();
  for (const e of list) {
    if (!e.k || (e.cadence !== "month" && e.cadence !== "quarter") || replaced.has(e.id) || !started(e) || (e.toDate && e.toDate < end)) continue;
    const s = sums.get(series(e)) ?? { cents: 0, n: 0 };
    sums.set(series(e), { cents: s.cents + e.cents, n: s.n + 1 });
  }
  return { replaced, sumOf: (e) => { const s = sums.get(series(e)); return s && s.n > 1 && !replaced.has(e.id) && started(e) ? s.cents : 0; } };
}

/** The expected costs with their comparison, and the fixed costs that have no expected amount yet. */
export function listExpected(db, filter = {}) {
  const payments = paymentsByKey(db), newest = String(db.prepare("SELECT max(date) AS d FROM tx").get().d ?? "");
  const list = entries(db), now = [newest, filter.to].filter(Boolean).sort()[0] ?? "", group = together(list, now);
  const rows = list.map((e) => {
    const sum = group.sumOf(e);
    const c = group.replaced.has(e.id) ? { status: "ended", paid: 0, diff: 0, date: "" } : compare(sum ? { ...e, cents: sum } : e, payments.get(e.k) ?? [], newest, filter.to);
    return {
      id: e.id, kind: e.kind, payee: e.payee, cents: e.cents, cadence: e.cadence, from: e.fromDate, to: e.toDate, k: e.k,
      merchant: e.k ? e.k.slice(e.k.indexOf("|") + 1) : "", docTitle: e.docTitle, fromDocument: !!e.docKey,
      perMonth: e.cadence === "once" ? 0 : Math.round(e.cents / PER_MONTH[e.cadence]), together: sum, ...c,
    };
  });
  const linked = new Set(rows.map((r) => r.k));
  const fixed = recurring(db, { account: filter.account, accounts: filter.accounts }).items.filter((x) => x.active);
  return {
    rows,
    missing: fixed.filter((x) => COST_CATEGORIES.has(x.category) && !linked.has(x.k)).slice(0, 50).map((x) => ({ k: x.k, merchant: x.merchant, category: x.category, perMonth: x.perMonth })),
    links: fixed.slice(0, 200).map((x) => ({ k: x.k, merchant: x.merchant })),
  };
}

/** Adds or changes one expected cost. `doc` is the suggestion it was confirmed from, found again on the server. */
export function saveExpected(db, o, doc) {
  const payee = String(o.payee ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
  const cents = Number(o.cents), from = String(o.from ?? ""), to = String(o.to ?? ""), k = String(o.k ?? "");
  if (!payee || !KINDS.includes(o.kind) || !CADENCES.includes(o.cadence)) throw fail("badValue");
  if (!Number.isInteger(cents) || cents < 1 || cents > 100_000_000) throw fail("badValue");
  if ((from && !isDate(from)) || (to && !isDate(to)) || (from && to && to < from)) throw fail("badDate");
  if (k && !db.prepare("SELECT 1 FROM tx WHERE mkey || '|' || merchant = ?").get(k)) throw fail("badValue");
  const values = [o.kind, payee, cents, o.cadence, from, to, k];
  if (o.id) {
    if (!db.prepare("UPDATE expected SET kind = ?, payee = ?, cents = ?, cadence = ?, fromDate = ?, toDate = ?, k = ? WHERE id = ?").run(...values, o.id).changes) throw fail("badValue");
    return { ok: true };
  }
  if (Number(db.prepare("SELECT count(*) AS n FROM expected").get().n) >= MAX_ENTRIES) throw fail("tooMany");
  db.prepare("INSERT OR IGNORE INTO expected(kind, payee, cents, cadence, fromDate, toDate, k, docKey, docTitle, at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(...values, doc?.key ?? null, doc?.title ?? "", new Date().toISOString());
  return { ok: true };
}

export function removeExpected(db, id) {
  db.prepare("DELETE FROM expected WHERE id = ?").run(id);
  return { ok: true };
}

const words = (s) => new Set(String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2));

/** The fixed cost a suggestion most likely belongs to: a shared name, or else the same monthly amount; "" when unsure. Pure. */
export function guessLink(suggestion, links) {
  const name = words(suggestion.payee);
  const byName = links.filter((l) => [...words(l.merchant)].some((w) => name.has(w)));
  if (byName.length === 1) return byName[0].k;
  const month = suggestion.cadence === "once" ? 0 : suggestion.cents / PER_MONTH[suggestion.cadence];
  const byAmount = (byName.length ? byName : links).filter((l) => l.perMonth && near(month, l.perMonth));
  return byAmount.length === 1 ? byAmount[0].k : "";
}

/** The archive's suggestions that were neither confirmed nor set aside, each with the fixed cost it seems to belong to. */
export function openSuggestions(db, found) {
  const done = new Set([...db.prepare("SELECT docKey FROM expected WHERE docKey IS NOT NULL").all(), ...db.prepare("SELECT docKey FROM expected_no").all()].map((r) => r.docKey));
  const links = recurring(db).items.filter((x) => x.active).map((x) => ({ k: x.k, merchant: x.merchant, perMonth: x.perMonth }));
  return found.filter((s) => !done.has(s.key)).slice(0, 100).map((s) => ({ ...s, k: guessLink(s, links) }));
}

export function dismissSuggestion(db, key) {
  db.prepare("INSERT OR IGNORE INTO expected_no(docKey) VALUES (?)").run(String(key).slice(0, 100));
  return { ok: true };
}
