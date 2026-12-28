// What the job pays back for travel, per month, against what was spent on fuel according to the bank.

const fail = (status, message) => Object.assign(new Error(message), { status });
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
// a payment is fuel when the owner says so, else when its category is fuel
const FROM = "FROM tx_net t LEFT JOIN fuel_mark f ON f.account = t.account AND f.seq = t.seq";
const IS_FUEL = "coalesce(f.fuel, t.category = 'fuel')";
const SPEND = "t.amount < 0 AND t.kind <> 'transfer'";

export function months(db) {
  const out = new Map();
  const at = (month) => out.get(month) ?? out.set(month, { month, reimbursed: 0, fuel: 0, count: 0, payslips: 0 }).get(month);
  for (const r of db.prepare("SELECT period, sum(travel) AS travel, count(*) AS n FROM payslip GROUP BY period").all()) Object.assign(at(String(r.period)), { reimbursed: Number(r.travel), payslips: Number(r.n) });
  for (const r of db.prepare(`SELECT substr(t.date, 1, 7) AS month, sum(-t.net) AS cents, count(*) AS n ${FROM} WHERE ${SPEND} AND ${IS_FUEL} GROUP BY month`).all()) Object.assign(at(String(r.month)), { fuel: Number(r.cents), count: Number(r.n) });
  const items = [...out.values()].sort((a, b) => b.month.localeCompare(a.month));
  // the overall share only counts months that have a payslip: without one the reimbursement is unknown, not zero
  const both = items.filter((m) => m.payslips);
  return { items: items.slice(0, 120), totals: { reimbursed: both.reduce((s, m) => s + m.reimbursed, 0), fuel: both.reduce((s, m) => s + m.fuel, 0) } };
}

/** The payments of one month that are or could be fuel; with words, any payment of that month. */
export function month(db, { month: m, q }) {
  if (!MONTH.test(String(m))) throw fail(400, "Bad month");
  const words = String(q ?? "").trim().toLowerCase().slice(0, 60);
  const which = words ? "instr(t.search, ?) > 0" : `(${IS_FUEL} OR t.category IN ('fuel', 'car', 'transport', 'uncategorised'))`;
  const rows = db.prepare(`SELECT t.id, t.date, -t.net AS cents, t.merchant, t.name, t.category, ${IS_FUEL} AS fuel ${FROM} WHERE ${SPEND} AND substr(t.date, 1, 7) = ? AND ${which} ORDER BY fuel DESC, t.date, t.id LIMIT 200`)
    .all(...(words ? [m, words] : [m]));
  return { items: rows.map((r) => ({ id: r.id, date: r.date, cents: r.cents, merchant: r.merchant || r.name, category: r.category, fuel: !!r.fuel })) };
}

export function mark(db, { id, on }) {
  const row = db.prepare("SELECT account, seq FROM tx WHERE id = ?").get(id);
  if (!row) throw fail(404, "No such transaction");
  db.prepare("INSERT INTO fuel_mark(account, seq, fuel) VALUES (?, ?, ?) ON CONFLICT(account, seq) DO UPDATE SET fuel = excluded.fuel").run(row.account, row.seq, on === true ? 1 : 0);
  return { ok: true };
}
