// Fixed costs and subscriptions over the years: what was paid per month and per year, and when a price changed. Integer cents.
import { whereSql } from "./query.mjs";
import { fixedKey, recurring, rhythm } from "./reports.mjs";

/** The WHERE clause (code-made, values bound) with room for one more condition. */
const andWhere = (where) => (where ? where + " AND" : "WHERE");

/** The months (yyyy-mm) the data covers for this filter. */
function coveredMonths(db, filter) {
  const { where, values } = whereSql(filter);
  return db.prepare(`SELECT DISTINCT substr(date, 1, 7) AS m FROM tx ${where} ORDER BY m`).all(...values).map((r) => String(r.m));
}

/** Price steps of one contract: a new amount that then stays (or is the latest one), so a single odd bill is not a "change". Pure. */
export function priceSteps(payments) {
  const out = [], same = (a, b) => Math.abs(a - b) < Math.max(50, a * 0.01);
  let price = payments[0]?.amount;
  for (let i = 1; i < payments.length; i++) {
    const p = payments[i], next = payments[i + 1];
    if (same(price, p.amount) || (next && !same(p.amount, next.amount))) continue;
    out.push({ date: p.date, from: price, to: p.amount });
    price = p.amount;
  }
  return out;
}

/** Every month "YYYY-MM" from the first to the last one. Pure. */
export function monthsBetween(first, last) {
  const out = [];
  let [y, m] = first.split("-").map(Number);
  while (`${y}-${String(m).padStart(2, "0")}` <= last && out.length < 1200) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

/** What was paid in the period (filter.from, filter.to): a column per month, or per year when the period is longer than two years. */
export function fixedCosts(db, filter = {}) {
  const account = { account: filter.account, accounts: filter.accounts };
  const { where, values } = whereSql(account);
  const rows = db.prepare(`SELECT mkey, merchant, category, date, amount, code, mandateId, kind, paidBack, net FROM tx_net ${andWhere(where)} kind IN ('expense', 'refund') AND mkey <> '' ORDER BY mkey, date, id`).all(...values);
  // a fixed cost repeats (or the owner says it is one): one payment at a shop never is
  const found = recurring(db, account), contracted = new Map();
  for (const x of found.items) if (!contracted.has(x.k)) contracted.set(x.k, x);
  const inPeriod = (date) => (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to);
  const all = rows.filter((r) => contracted.has(fixedKey(r)));
  const wanted = all.filter((r) => inPeriod(r.date));
  // only months the data covers count, for a fair monthly average
  const covered = coveredMonths(db, { ...account, from: filter.from, to: filter.to });
  const months = covered.length ? monthsBetween(covered[0], covered.at(-1)) : [];
  const size = months.length > 24 ? 4 : 7;
  const columns = [...new Set(months.map((m) => m.slice(0, size)))];
  const at = new Map(columns.map((c, i) => [c, i]));

  const merchants = new Map(), categories = new Map(), contracts = new Map();
  for (const r of wanted) {
    // what it cost after what others paid back; price changes below are judged on the full price
    const column = at.get(r.date.slice(0, size)), paid = -Number(r.net);
    const k = fixedKey(r), c = contracted.get(k);
    const m = merchants.get(k) ?? { k, mkey: r.mkey, merchant: r.merchant, category: r.category, note: c.note, state: c.state, cadence: c.cadence, last: c.last, next: c.active ? c.next : "", payments: c.count, perMonth: c.perMonth, perYear: c.yearly, total: 0, values: Array(columns.length).fill(0) };
    m.merchant = r.merchant; m.category = r.category; m.total += paid; m.values[column] += paid;
    merchants.set(k, m);
  }
  for (const m of merchants.values()) {
    const c = categories.get(m.category) ?? { category: m.category, total: 0, values: Array(columns.length).fill(0) };
    c.total += m.total; m.values.forEach((v, i) => { c.values[i] += v; });
    categories.set(m.category, c);
  }
  for (const r of all) if (r.kind === "expense") { const k = r.mkey + "|" + r.mandateId, list = contracts.get(k) ?? []; list.push(r); contracts.set(k, list); }
  const changes = [];
  for (const list of contracts.values()) {
    if (!rhythm(list)) continue;
    const days = [];
    for (const r of list) { const last = days.at(-1); if (last?.date === r.date) last.amount -= Number(r.amount); else days.push({ date: r.date, amount: -Number(r.amount) }); }
    const newest = list.at(-1);
    for (const s of priceSteps(days)) if (inPeriod(s.date)) changes.push({ ...s, mkey: newest.mkey, merchant: newest.merchant, category: newest.category });
  }
  changes.sort((a, b) => b.date.localeCompare(a.date));
  const list = [...merchants.values()];
  return {
    columns, months: covered.length,
    total: list.reduce((s, m) => s + m.total, 0),
    paidBack: wanted.reduce((s, r) => s + Number(r.paidBack), 0),
    categories: [...categories.values()].sort((a, b) => b.total - a.total),
    merchants: list.sort((a, b) => a.category.localeCompare(b.category) || b.total - a.total).slice(0, 200),
    changes: changes.slice(0, 200),
    hidden: found.hidden,
  };
}
