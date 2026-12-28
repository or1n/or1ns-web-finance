// How likely an incoming payment pays back an outgoing one. Pure: no database, integer cents, every point has a named reason.
import { plain } from "./classify.mjs";

const DAY = 864e5;
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
export const SUGGEST_AT = 40, HIGH_AT = 75;
const EVIDENCE = new Set(["words", "topic", "learnedMerchant", "learnedCategory"]);
/** How far back a one-off payment may lie, and how far after the money (a payback sent ahead). */
export const LOOK_BACK = 45, LOOK_AHEAD = 3;

// bank and request words say nothing about what was bought
const STOP = new Set(["tikkie", "betaalverzoek", "betaling", "rabobank", "rabo", "bank", "betaalpas", "pasvolgnr", "transactie", "kenmerk", "omschrijving", "iban", "naam", "datum", "tijd", "voor", "from", "with", "payment", "request", "ideal", "wero", "apple", "google", "maestro", "term"]);
/** What a payback's own words say it is for, and the categories such a purchase has. */
/** @type {[RegExp, string[]][]} */
const TOPICS = [
  [/\b(kip|eten|lunch|diner|dinner|food|pizza|sushi|friet|patat|broodje|avondeten|bbq|ontbijt|drinken|drankjes|borrel|bier|koffie)\b/, ["eatingOut", "groceries"]],
  [/\b(boodschappen|groceries|supermarkt)\b/, ["groceries"]],
  [/\b(ticket|tickets|kaartje|kaartjes|concert|festival|film|bios|bioscoop|entree|show|wedstrijd|pretpark|escape|bowling|karten)\b/, ["entertainment", "travel", "sport"]],
  [/\b(benzine|tanken|brandstof|diesel|gas|rit|ritje|parkeren|parking|auto|taxi|uber|trein)\b/, ["car", "fuel", "transport"]],
  [/\b(vakantie|hotel|vlucht|vliegticket|reis|trip|airbnb|huisje)\b/, ["travel"]],
  [/\b(cadeau|kado|cadeautje|verjaardag)\b/, ["gifts", "shopping", "onlineMarket", "games"]],
  [/\b(abonnement|netflix|spotify|disney|youtube|premium)\b/, ["subscriptions", "entertainment", "telecom"]],
];
const SOCIAL = new Set(["eatingOut", "groceries", "entertainment", "travel", "transport", "car", "fuel", "gifts", "shopping", "onlineMarket", "games", "hobbies", "electronics", "sport", "subscriptions"]);
/** Categories nobody pays you back for in a one-off way. */
export const NEVER_SHARED = new Set(["cash", "fees", "debt", "savings", "investments", "lent", "transfer", "taxes", "insurance"]);

export const words = (text) => new Set(plain(text).split(" ").filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w)));

export const isRequest = (row) => row.code === "bv" || /\b(tikkie|betaalverzoek)\b/.test(plain(`${row.name} ${row.ultimateName} ${row.merchant} ${row.description}`));

/** Who sent it, as a key: the name without the request service's own words. Empty when the bank names nobody. */
export const payerKey = (row) => plain(row.name || row.ultimateName).replace(/\b(via|tikkie|betaalverzoek|inz|hr|mw|mevr|dhr)\b/g, " ").replace(/\s+/g, " ").trim();

/** The number of equal shares (1 = all of it) that gives this amount, within what request amounts are rounded to. 0 when none. */
export function equalShare(cents, total) {
  if (cents <= 0 || total <= 0) return 0;
  const n = Math.round(total / cents);
  if (n < 1 || n > 12) return 0;
  return Math.abs(total / n - cents) <= Math.max(5, cents * 0.01) ? n : 0;
}

/**
 * @param {any} inRow incoming row @param {any} outRow outgoing row @param {{ open: number, learned?: Map<string, { merchants: Set<string>, categories: Set<string> }> }} ctx
 * `open` is what of the incoming amount is still unallocated.
 * @returns {{ score: number, cents: number, reasons: string[] } | null}
 */
export function scorePair(inRow, outRow, ctx) {
  const gross = -outRow.amount, left = gross - outRow.paidBack;
  const days = daysBetween(outRow.date, inRow.date);
  if (left <= 0 || days < -LOOK_AHEAD || days > LOOK_BACK || NEVER_SHARED.has(outRow.category)) return null;
  const open = ctx.open, reasons = [];
  let score = 0;
  const add = (points, reason) => { score += points; reasons.push(reason); };
  // more than what is left of the expense: it pays something else (too)
  if (open > left + Math.max(50, left * 0.02)) return null;
  const n = equalShare(open, gross);
  if (n === 1) add(25, "exact"); else if (n > 1) add(n <= 6 ? 30 : 18, "split");
  // the sender's own name and account numbers are not words about what was bought
  const who = words(inRow.name), said = words(inRow.description), bought = words(`${outRow.merchant} ${outRow.description}`);
  if ([...said].some((w) => !who.has(w) && !/\d/.test(w) && bought.has(w))) add(30, "words");
  const hay = plain(inRow.description);
  if (TOPICS.some(([re, cats]) => re.test(hay) && cats.includes(outRow.category))) add(25, "topic");
  const gap = Math.abs(days);
  add(gap <= 2 ? 25 : gap <= 7 ? 18 : gap <= 14 ? 10 : 3, gap <= 7 ? "sameWeek" : "recent");
  if (SOCIAL.has(outRow.category)) add(5, "social");
  if (isRequest(inRow)) add(10, "request");
  const before = ctx.learned?.get(payerKey(inRow));
  if (before?.merchants.has(outRow.mkey)) add(30, "learnedMerchant");
  else if (before?.categories.has(outRow.category)) add(12, "learnedCategory");
  // timing alone is no reason: the amount, the words or what was learned has to point at this expense
  // an amount that fits counts only close to the purchase: far from it, many amounts fit by chance
  if (!reasons.some((r) => EVIDENCE.has(r) || (gap <= 14 && (r === "exact" || r === "split")))) return null;
  return { score: Math.min(score, 99), cents: Math.min(open, left), reasons };
}
