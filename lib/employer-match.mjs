// Pay from your employer: which of it is the monthly salary, and which expenses an irregular payment repays.
// Pure: no database, integer cents.
import { plain } from "./classify.mjs";
import { own } from "./own.mjs";
import { daysBetween } from "./match.mjs";

/** How far before a repayment the expense may lie, and how long after it (money paid ahead). */
export const BACK_DAYS = 100, AHEAD_DAYS = 10;
/** An expense this close before the payment may be linked without asking, when nothing else fits. */
const SURE_DAYS = 60;
export const MAX_PARTS = 4;
const POOL = 40, MAX_SUMS = 20;

/** The employer of the example profile, always known. */
export const DEMO_EMPLOYER = "Voorbeeld Organisatie";
/** Only the payer's name counts: a friend whose description names your employer is not your employer. */
export const isEmployer = (row) => {
  const who = plain(`${row.name} ${row.ultimateName}`);
  return who.includes(plain(DEMO_EMPLOYER)) || !!own.employerRe?.test(who);
};

const PAY_WORDS = /\b(salaris|salary|nettoloon|loon|vakantiegeld|vakantie uitkering|eindejaarsuitkering)\b/;
const CLAIMS = "declaratie|declaraties|reiskosten|onkosten|voorschot|terugbetaling|reisdecl|decl";
const claimRe = () => new RegExp(`\\b(${[CLAIMS, own.claimWords].filter(Boolean).join("|")})\\b`);
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const monthNo = (date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));

/**
 * The ids of the payments that are regular pay. A salary word says so, a claim word says not. Otherwise it is the one payment
 * of its month that is closest to the usual monthly amount (judged over half a year on each side, so a raise is followed).
 * @param {{ id: number, date: string, amount: number, text: string }[]} payments incoming from your employer
 */
export function regularPay(payments) {
  const out = new Set(), CLAIM_WORDS = claimRe(), rows = payments.map((p) => ({ ...p, month: monthNo(p.date), words: plain(p.text) }));
  const top = new Map();
  for (const r of rows) {
    if (PAY_WORDS.test(r.words) && !CLAIM_WORDS.test(r.words)) out.add(r.id);
    if (!CLAIM_WORDS.test(r.words)) top.set(r.month, Math.max(top.get(r.month) ?? 0, r.amount));
  }
  for (const month of top.keys()) {
    const inMonth = rows.filter((r) => r.month === month);
    if (inMonth.some((r) => out.has(r.id))) continue;
    const around = [...top].filter(([m]) => Math.abs(m - month) <= 6).map(([, amount]) => amount);
    if (around.length < 3) continue;
    const usual = median(around);
    const near = inMonth.filter((r) => !CLAIM_WORDS.test(r.words) && r.amount >= usual * 0.75 && r.amount <= usual * 1.35)
      .sort((a, b) => Math.abs(a.amount - usual) - Math.abs(b.amount - usual));
    if (near[0]) out.add(near[0].id);
  }
  return out;
}

/** Sets of 2 to MAX_PARTS items that add up to exactly the target, at most MAX_SUMS of them. */
export function findSums(target, items) {
  const list = items.filter((i) => i.cents > 0 && i.cents < target).sort((a, b) => b.cents - a.cents);
  const found = [], picked = [];
  const walk = (from, left) => {
    if (!left) { if (picked.length > 1) found.push([...picked]); return; }
    if (picked.length === MAX_PARTS) return;
    for (let i = from; i < list.length && found.length < MAX_SUMS; i++) {
      // sorted big to small: when this one and as many more of its size cannot reach it, none after it can
      if (list[i].cents * (MAX_PARTS - picked.length) < left) return;
      if (list[i].cents > left) continue;
      picked.push(list[i]); walk(i + 1, left - list[i].cents); picked.pop();
    }
  };
  walk(0, target);
  return found;
}

const inWindow = (date, expense) => { const d = daysBetween(expense.date, date); return d >= -AHEAD_DAYS && d <= BACK_DAYS; };
const timing = (days) => (days < 0 ? -10 : days <= 31 ? 15 : days <= 60 ? 8 : 0);
const WORK = new Set(["transport", "car", "fuel", "travel", "clothing", "electronics", "education", "eatingOut", "shopping"]);

/**
 * The expenses that may be repaid by `open` cents received on `date`: single ones of exactly that amount first, else sums.
 * `sure` only for one single exact expense, paid shortly before, that no other irregular payment wants too.
 * @param {{ date: string, open: number }} payment
 * @param {{ id: number, date: string, cents: number, category?: string }[]} expenses cents still open on each
 * @param {{ rivals?: number }} [o] rivals: other irregular payments of the same amount that could take these expenses
 */
export function suggestFor({ date, open }, expenses, { rivals = 0 } = {}) {
  if (!(open > 0)) return { options: [], sure: false };
  const near = expenses.filter((e) => inWindow(date, e)).sort((a, b) => Math.abs(daysBetween(a.date, date)) - Math.abs(daysBetween(b.date, date)));
  const singles = near.filter((e) => e.cents === open).map((e) => {
    const days = daysBetween(e.date, date), work = WORK.has(e.category ?? "");
    return { parts: [e], score: Math.min(70 + timing(days) + (work ? 5 : 0), 95), reasons: ["exact", ...(days >= 0 && days <= 31 ? ["recent"] : []), ...(work ? ["work"] : [])] };
  }).sort((a, b) => b.score - a.score);
  if (singles.length) {
    // several of the same amount, or several payments for it: the owner picks
    if (singles.length > 1 || rivals) for (const s of singles) { s.score = Math.min(s.score, 60); s.reasons.push("several"); }
    const days = daysBetween(singles[0].parts[0].date, date);
    return { options: singles.slice(0, 3), sure: singles.length === 1 && !rivals && days >= 0 && days <= SURE_DAYS && open % 500 !== 0 };
  }
  const sums = findSums(open, near.slice(0, POOL)).map((parts) => {
    const far = Math.max(...parts.map((e) => daysBetween(e.date, date)));
    const score = 68 - (parts.length - 2) * 10 + (far <= 31 ? 6 : 0) - (parts.some((e) => e.date > date) ? 10 : 0);
    return { parts, score, far, reasons: ["sum", ...(far <= 31 ? ["recent"] : [])] };
  }).sort((a, b) => b.score - a.score || a.far - b.far);
  if (sums.length > 1 || rivals) for (const s of sums) { s.score = Math.min(s.score, 50); s.reasons.push("several"); }
  return { options: sums.slice(0, 3).map(({ far, ...s }) => s), sure: false };
}

/** "47,35", "€ 47.35" or "47" as cents; null when the text is not an amount. */
export function amountOf(text) {
  const m = /^\s*€?\s*(\d{1,7})(?:[.,](\d{1,2}))?\s*$/.exec(String(text ?? ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
