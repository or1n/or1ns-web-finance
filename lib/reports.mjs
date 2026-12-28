// Overview numbers and recurring payments. All sums are integer cents; transfers between own accounts are never income or spending.
import { findLookup } from "./lookup.mjs";
import { whereSql } from "./query.mjs";

/** The WHERE clause (code-made, values bound) with room for one more condition. */
const andWhere = (where) => (where ? where + " AND" : "WHERE");

/** @returns totals, per category, per month and per merchant for the filtered rows. */
export function overview(db, filter) {
  const { where, values } = whereSql(filter);
  const sums = db.prepare(`SELECT coalesce(sum(CASE WHEN kind = 'income' THEN net END), 0) AS income, coalesce(-sum(CASE WHEN kind = 'expense' THEN amount END), 0) AS gross, coalesce(sum(CASE WHEN kind = 'refund' THEN net END), 0) AS refunds, coalesce(sum(CASE WHEN kind = 'expense' THEN paidBack END), 0) AS paidBack, coalesce(sum(CASE WHEN kind = 'transfer' AND amount < 0 THEN -amount END), 0) AS moved, coalesce(sum(CASE WHEN kind = 'expense' THEN forOthers END), 0) AS others, count(*) AS n, min(date) AS first, max(date) AS last FROM tx_net ${where}`).get(...values);
  const income = Number(sums.income), spending = Number(sums.gross) - Number(sums.refunds) - Number(sums.paidBack) - Number(sums.others);
  const categories = db.prepare(`SELECT category, -sum(net) AS spent, count(*) AS n FROM tx_net ${andWhere(where)} kind IN ('expense', 'refund') GROUP BY category ORDER BY spent DESC`).all(...values);
  const incomes = db.prepare(`SELECT category, sum(net) AS amount, count(*) AS n FROM tx_net ${andWhere(where)} kind = 'income' GROUP BY category HAVING sum(net) <> 0 ORDER BY amount DESC`).all(...values);
  const months = db.prepare(`SELECT substr(date, 1, 7) AS month, coalesce(sum(CASE WHEN kind = 'income' THEN net END), 0) AS income, coalesce(-sum(CASE WHEN kind IN ('expense', 'refund') THEN net END), 0) AS spending FROM tx_net ${where} GROUP BY month ORDER BY month DESC LIMIT 120`).all(...values);
  const merchants = db.prepare(`SELECT mkey, max(merchant) AS merchant, max(category) AS category, -sum(net) AS spent, count(*) AS n FROM tx_net ${andWhere(where)} kind IN ('expense', 'refund') GROUP BY mkey ORDER BY spent DESC LIMIT 25`).all(...values);
  return {
    count: sums.n, first: sums.first, last: sums.last, income, spending, net: income - spending, refunds: Number(sums.refunds), paidBack: Number(sums.paidBack), grossSpending: Number(sums.gross) - Number(sums.refunds), moved: Number(sums.moved), forOthers: Number(sums.others),
    categories, incomes, months: months.reverse().map((m) => ({ ...m, net: Number(m.income) - Number(m.spending) })), merchants,
  };
}

const DAY = 864e5;
const CADENCES = [
  { id: "weekly", days: 7, low: 5, high: 9, min: 6, perYear: 52 },
  { id: "fourWeekly", days: 28, low: 27, high: 29, min: 4, perYear: 13 },
  { id: "monthly", days: 30.44, low: 26, high: 35, min: 3, perYear: 12 },
  { id: "quarterly", days: 91, low: 80, high: 100, min: 3, perYear: 4 },
  { id: "halfYearly", days: 182, low: 165, high: 200, min: 3, perYear: 2 },
  { id: "yearly", days: 365, low: 345, high: 385, min: 2, perYear: 1 },
];
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const share = (a, ok) => a.filter(ok).length / a.length;

/** Categories where a regular payment is a contract. */
export const CONTRACT_CATEGORIES = new Set(["housing", "utilities", "telecom", "insurance", "subscriptions", "sport", "taxes"]);
// buying again and again at a shop is not a contract
const SHOPS = new Set(["groceries", "eatingOut", "personalCare", "shopping", "onlineMarket", "electronics", "clothing", "home", "fuel", "cash", "hobbies"]);
const REQUEST = /\b(tikkie|betaalverzoek)\b/i;
const direct = (code) => code === "ei" || code === "eb";

/** Can these payments be a fixed cost at all: a contract category, a direct debit outside the shops, or marked as a subscription. */
export function isContract(rows) {
  const last = rows.at(-1);
  if (REQUEST.test(last.merchant) || last.category === "savings" || last.category === "investments") return false;
  if (rows.some((r) => r.sub)) return true;
  return CONTRACT_CATEGORIES.has(last.category) || (direct(last.code) && !SHOPS.has(last.category));
}

function days(rows) {
  const out = [];
  for (const r of rows) { const last = out.at(-1); if (last?.date === r.date) last.amount -= r.amount; else out.push({ date: r.date, amount: -r.amount, code: r.code }); }
  return out;
}
const gapsOf = (list) => list.slice(1).map((d, i) => Math.round((Date.parse(d.date) - Date.parse(list[i].date)) / DAY));
function describe(all, c) {
  const recent = all.slice(-12), last = all.at(-1), perYear = c.perYear;
  return { cadence: c.id, amount: last.amount, typical: median(recent.map((d) => d.amount)), yearly: last.amount * perYear, count: all.length, first: all[0].date, last: last.date, next: new Date(Date.parse(last.date) + Math.round(c.days) * DAY).toISOString().slice(0, 10), days: c.days };
}

/**
 * A payment repeats when the gaps between its dates fit one rhythm (70 % of them) and the amount holds steady. Direct debits
 * may vary more (energy, phone). With `loose` (a direct debit of a contract) the dates alone decide: a discount that ends or
 * a new price does not hide a contract. Several payments on one day count once.
 * @param {{ date: string, amount: number, code: string }[]} rows one merchant, outgoing, oldest first
 * @param {{ loose?: boolean }} [o]
 */
export function rhythm(rows, { loose = false } = {}) {
  const all = days(rows);
  if (all.length < 2) return null;
  const recent = all.slice(-12), gaps = gapsOf(recent), gap = median(gaps);
  const c = CADENCES.find((x) => gap >= x.low && gap <= x.high);
  if (!c || recent.length < c.min || share(gaps, (g) => g >= c.low && g <= c.high) < 0.7) return null;
  const amount = median(recent.map((d) => d.amount));
  // direct debits vary (energy), a standing transfer a little; card and iDEAL payments must be the same price to count
  const code = recent.at(-1).code, tolerance = direct(code) ? 0.35 : code === "bg" || code === "db" ? 0.12 : 0.02;
  if (!(loose && direct(code)) && share(recent, (d) => Math.abs(d.amount - amount) <= amount * tolerance) < 0.7) return null;
  return describe(all, c);
}
/** For a payment the owner calls fixed: the closest rhythm of its dates, monthly when they say nothing. */
function ownRhythm(rows) {
  const all = days(rows), gap = all.length > 1 ? median(gapsOf(all.slice(-12))) : 30;
  return describe(all, CADENCES.reduce((best, c) => (Math.abs(c.days - gap) < Math.abs(best.days - gap) ? c : best)));
}

/** What the owner said per fixed cost: "mkey|shown name" -> { state, note }. */
export const fixedMemory = (db) => new Map(db.prepare("SELECT k, state, note FROM memory_fixed").all().map((r) => [String(r.k), { state: String(r.state), note: String(r.note) }]));
export const fixedKey = (row) => `${row.mkey}|${row.merchant}`;

/**
 * Recurring outgoing payments. The rhythm is judged over the whole history; a period (from, to) keeps the ones paid in it and adds
 * what was paid then. "active" is judged against the newest date in the data, not against today.
 */
export function recurring(db, filter = {}) {
  const { where, values } = whereSql({ account: filter.account, accounts: filter.accounts });
  const newest = db.prepare("SELECT max(date) AS d FROM tx").get().d;
  const rows = db.prepare(`SELECT mkey, merchant, category, date, amount, code, mandateId, sub, paidBack FROM tx_net ${andWhere(where)} amount < 0 AND kind = 'expense' AND mkey <> '' ORDER BY mkey, date, id`).all(...values);
  const groups = new Map();
  for (const r of rows) { const k = fixedKey(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const said = fixedMemory(db);
  const period = !!(filter.from || filter.to), inPeriod = (r) => (!filter.from || r.date >= filter.from) && (!filter.to || r.date <= filter.to);
  const out = [], hidden = [];
  const add = (k, list, r) => {
    const paid = list.filter(inPeriod), own = said.get(k), looked = findLookup(list.at(-1).mkey, r.amount);
    const state = own?.state || looked?.fixed || "";
    if (period && !paid.length) return;
    const { days: every, ...rest } = r, newestRow = list.at(-1);
    const cancelled = state === "cancelled";
    out.push({ ...rest, k, mkey: newestRow.mkey, merchant: newestRow.merchant, category: newestRow.category, sub: newestRow.sub, state,
      note: own?.note || looked?.note || "", perMonth: Math.round(r.yearly / 12), mandates: list.map((x) => x.mandateId),
      paid: paid.reduce((t, x) => t - Number(x.amount) - Number(x.paidBack), 0), paidBack: paid.reduce((t, x) => t + Number(x.paidBack), 0), times: paid.length,
      active: !cancelled && (Date.parse(String(newest)) - Date.parse(r.last)) / DAY <= every * 1.5 });
  };
  for (const [k, list] of groups) {
    const state = said.get(k)?.state || findLookup(list.at(-1).mkey, list.at(-1).amount)?.fixed || "";
    if (state === "no") { hidden.push({ k, merchant: list.at(-1).merchant }); continue; }
    const contract = state === "yes" || state === "cancelled" || isContract(list);
    if (!contract) continue;
    const loose = CONTRACT_CATEGORIES.has(list.at(-1).category);
    const whole = rhythm(list, { loose });
    if (whole) { add(k, list, whole); continue; }
    // one company can have several contracts: the mandate keeps them apart
    const byMandate = new Map();
    for (const r of list) byMandate.set(r.mandateId, [...(byMandate.get(r.mandateId) ?? []), r]);
    const before = out.length;
    if (byMandate.size > 1) for (const part of byMandate.values()) { const r = rhythm(part, { loose }); if (r) add(k, part, r); }
    if (out.length === before && state) add(k, list, ownRhythm(list));
  }
  out.sort((a, b) => Number(b.active) - Number(a.active) || b.yearly - a.yearly);
  return { items: out.slice(0, 500).map(({ mandates, ...x }) => x), hidden: hidden.slice(0, 200), yearly: out.filter((x) => x.active).reduce((t, x) => t + x.yearly, 0), paid: out.reduce((t, x) => t + x.paid, 0), paidBack: out.reduce((t, x) => t + x.paidBack, 0) };
}

/** Stores what the owner says about a fixed cost; only what is given changes. */
export function markFixed(db, { k, id, state, note }) {
  let key = typeof k === "string" ? k.slice(0, 200) : "";
  if (!key && id) { const row = db.prepare("SELECT mkey, merchant FROM tx WHERE id = ?").get(Number(id) || 0); if (row?.mkey) key = fixedKey(row); }
  if (!key.includes("|")) throw Object.assign(new Error("Not found"), { status: 404 });
  const have = db.prepare("SELECT state, note FROM memory_fixed WHERE k = ?").get(key);
  const next = ["", "yes", "no", "cancelled"].includes(state) ? state : String(have?.state ?? "");
  const text = typeof note === "string" ? note.trim().slice(0, 160) : String(have?.note ?? "");
  db.prepare("INSERT INTO memory_fixed(k, state, note) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET state = excluded.state, note = excluded.note").run(key, next, text);
  return { ok: true };
}
