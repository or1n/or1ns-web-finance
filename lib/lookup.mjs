// Readable names and categories for merchants that were looked up (by business name only). The list is the owner's own data: it is read
// from data/merchants.json (never in git) as [{ "match": "words of the merchant key", "name": "Shown name", "category": "id",
// "note": "what it is for", "amount": cents }]. With an amount the entry fits payments of about that size (within 15 %), for a
// company that collects several contracts under one name. "fixed": "no" or "cancelled" says it is not (or no longer) a fixed cost.
import { readFileSync } from "node:fs";
import { CATEGORY_IDS } from "../js/categories.mjs";

let entries = [];
const fold = (s) => ` ${String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

export function setLookup(list) {
  entries = (Array.isArray(list) ? list : [])
    .filter((e) => e && typeof e.match === "string" && e.match.trim().length > 1 && CATEGORY_IDS.has(e.category))
    .map((e) => ({ needle: fold(e.match), name: String(e.name || e.match).slice(0, 80), category: e.category, note: String(e.note ?? "").slice(0, 160), amount: Number.isSafeInteger(e.amount) && e.amount > 0 ? e.amount : 0, fixed: ["yes", "no", "cancelled"].includes(e.fixed) ? e.fixed : "" }))
    .sort((a, b) => b.needle.length - a.needle.length || Number(!!b.amount) - Number(!!a.amount));
}
/** A missing or broken file means no lookups. */
export function loadLookup(file) {
  try { setLookup(JSON.parse(readFileSync(file, "utf8"))); } catch { setLookup([]); }
}
export function findLookup(merchantKey, cents) {
  const hay = fold(merchantKey), size = Math.abs(Number(cents) || 0);
  // card terminals glue shop numbers to the name ("subway50791"): the key without runs of digits counts too
  const bare = fold(hay.replace(/\d{3,}/g, " "));
  const hits = entries.filter((e) => hay.includes(e.needle) || bare.includes(e.needle));
  const priced = hits.filter((e) => e.amount && size && Math.abs(size - e.amount) <= e.amount * 0.15).sort((a, b) => Math.abs(size - a.amount) - Math.abs(size - b.amount));
  return priced[0] ?? hits.find((e) => !e.amount) ?? null;
}
export const lookupText = () => JSON.stringify(entries);
