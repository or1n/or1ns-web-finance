// What the Personal hub may read from this app (docs: personal/hub/README.md): counts and dates only, never names, titles or amounts.
// Read only. `folder` is one profile's data folder; null when there is nothing there. Finance: how many payments, and when a quarterly, yearly or one-off cost comes round.
import { join } from "node:path";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { plain } from "./classify.mjs";

const STEP = { quarter: 3, year: 12 };
/** The first date on or after `today` on which a cost that started on `from` comes round; "" for a one-off in the past. */
export function nextDate(from, cadence, today) {
  if (from >= today) return from;
  if (!STEP[cadence]) return "";
  const [y, m, d] = from.split("-").map(Number);
  for (let k = 1; k <= 400; k++) {
    const month = new Date(Date.UTC(y, m - 1 + k * STEP[cadence], 1)), last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    const date = month.toISOString().slice(0, 8) + String(Math.min(d, last)).padStart(2, "0");
    if (date >= today) return date;
  }
  return "";
}

export async function overview(folder, today) {
  const file = join(folder, "finance.db");
  if (!existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const n = db.prepare("SELECT count(*) AS n FROM tx").get().n;
    const costs = db.prepare("SELECT cadence, fromDate, toDate FROM expected WHERE cadence IN ('quarter','year','once') AND fromDate<>'' LIMIT 500").all();
    const due = costs.map((c) => nextDate(String(c.fromDate), String(c.cadence), today)).map((date, i) => ({ date, key: "cost", end: String(costs[i].toDate) }))
      .filter((d) => d.date && (!d.end || d.date <= d.end)).map(({ date, key }) => ({ date, key }));
    return { counts: [{ key: "transactions", n }], due };
  } finally { db.close(); }
}

/** Organisations this app knows by name, most used first; transfers between own accounts are left out. */
export async function parties(folder) {
  const file = join(folder, "finance.db");
  if (!existsSync(file)) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try { return db.prepare("SELECT name, count(*) AS n FROM tx WHERE name<>'' AND kind<>'transfer' GROUP BY name ORDER BY n DESC, name LIMIT 300").all().map((r) => ({ name: String(r.name), n: Number(r.n) })); }
  finally { db.close(); }
}

/** Search for the Personal hub: the titles of the matching records, newest first. Read only, declared fields. */
export async function search(folder, words, limit) {
  const file = join(folder, "finance.db");
  // the search column holds plain letters and digits, so the words are made the same way
  const like = words.flatMap((w) => plain(w).split(" ")).filter(Boolean).slice(0, 6).map((w) => `%${w}%`);
  if (!like.length || !existsSync(file)) return { total: 0, items: [] };
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const where = "FROM tx WHERE " + like.map(() => "search LIKE ?").join(" AND ");
    const total = Number(db.prepare("SELECT count(*) AS n " + where).get(...like).n);
    const rows = db.prepare("SELECT id, date, amount, merchant, name " + where + " ORDER BY date DESC, id DESC LIMIT ?").all(...like, limit);
    return { total, items: rows.map((r) => ({ type: "payment", id: String(r.id), title: String(r.merchant || r.name), date: String(r.date), cents: Number(r.amount) })) };
  } finally { db.close(); }
}
