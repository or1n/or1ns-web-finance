// Pay from your employer: which of it is the monthly salary, and which expenses an irregular payment repays.
// Pure: no database, integer cents.
import { plain } from "./classify.mjs";
import { own } from "./own.mjs";
import { daysBetween } from "./match.mjs";

/** How far before a repayment the expense may lie, and how long after it (money paid ahead). */
export const BACK_DAYS = 100, AHEAD_DAYS = 10;
/** Paid in advance: how long before the cost the money may arrive, and how far the cost may lie from the claim date. */
export const ADVANCE_DAYS = 200;
const CLAIM_NEAR = 45;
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

/** The dates a claim names in its description, "dd/mm/yy", as ISO dates. */
export const claimDates = (text) => [...String(text ?? "").matchAll(/\b(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/(20)?(\d\d)\b/g)].map((m) => `20${m[4]}-${m[2]}-${m[1]}`);
/** How well a payment and a cost go together by their dates: 2 the claim date says so, 1 the usual window, 0.5 in advance, 0 not. */
function fit(payment, expense) {
  const days = daysBetween(expense.date, payment.date), claims = claimDates(payment.text);
  if (days > BACK_DAYS || days < -ADVANCE_DAYS) return { strength: 0, off: 0 };
  const off = Math.min(...claims.map((c) => Math.abs(daysBetween(c, expense.date))), Infinity);
  if (off <= CLAIM_NEAR) return { strength: 2, off };
  return { strength: days >= -AHEAD_DAYS ? 1 : 0.5, off };
}
const timing = (days) => (days < 0 ? -10 : days <= 31 ? 15 : days <= 60 ? 8 : 0);
/**
 * What the owner said before about the employer repaying a payee or a kind of cost: links kept count for it, links refused or
 * taken back against it. It only reorders and holds back; it never makes a match certain.
 * @param {{ mkey?: string, category?: string }} expense
 * @param {{ paid: Map<string, number>, kinds: Set<string>, refused: Map<string, number> }} [habits]
 */
function habit(expense, habits) {
  const key = expense.mkey ?? "";
  const paid = (key && habits?.paid.get(key)) || 0, refused = (key && habits?.refused.get(key)) || 0;
  if (refused > paid) return { points: -15, reason: "refused" };
  if (paid) return { points: 8, reason: "before" };
  return habits?.kinds.has(expense.category ?? "") ? { points: 3, reason: "kind" } : { points: 0, reason: "" };
}
const WORK = new Set(["transport", "car", "fuel", "travel", "clothing", "electronics", "education", "eatingOut", "shopping"]);

/**
 * The expenses that may be repaid by `open` cents received on `date`: single ones of exactly that amount first, else sums.
 * Money may come in advance; a claim date in the description then says which cost it is for. Over all open payments of the same
 * amount each cost goes to the one that fits it best. `sure` only when one single exact cost is left and no other payment fits it as well.
 * @param {{ date: string, open: number, text?: string }} payment
 * @param {{ id: number, date: string, cents: number, category?: string, mkey?: string }[]} expenses cents still open on each
 * @param {{ rivals?: number, habits?: Parameters<typeof habit>[1], others?: { date: string, open: number, text?: string }[] }} [o] others: the other open irregular
 * payments; rivals: payments not given that could take these expenses
 */
export function suggestFor(payment, expenses, { rivals = 0, others = [], habits } = {}) {
  const { date, open } = payment;
  if (!(open > 0)) return { options: [], sure: false };
  const fits = new Map(expenses.map((e) => [e, fit(payment, e)]));
  const near = expenses.filter((e) => fits.get(e).strength).sort((a, b) => Math.abs(daysBetween(a.date, date)) - Math.abs(daysBetween(b.date, date)));
  const same = others.filter((o) => o.open === open);
  const exact = near.filter((e) => e.cents === open).map((e) => {
    const me = fits.get(e), theirs = same.map((o) => fit(o, e));
    const beats = (a, b) => a.strength > b.strength || (a.strength === 2 && b.strength === 2 && a.off < b.off);
    return { e, ...me, lost: theirs.some((x) => beats(x, me)), contested: rivals > 0 || theirs.some((x) => x.strength && !beats(me, x) && !beats(x, me)) };
  });
  // a cost the claim date points at rules out the others; one that another payment fits better is left to it
  const free = exact.filter((x) => !x.lost), best = Math.max(0, ...free.map((x) => x.strength));
  const chosen = best === 2 ? free.filter((x) => x.strength === 2) : free;
  const singles = chosen.map(({ e, strength, off, contested }) => {
    const days = daysBetween(e.date, date), work = WORK.has(e.category ?? "");
    const score = strength === 2 ? 90 - Math.min(off, 20) : strength === 1 ? 70 + timing(days) : 45;
    const h = habit(e, habits);
    return { parts: [e], score: Math.max(Math.min(score + (work ? 5 : 0) + h.points, 95), 1), strength, off, contested, refused: h.points < 0, reasons: ["exact", ...(days >= 0 && days <= 31 ? ["recent"] : []), ...(work ? ["work"] : []), ...(h.reason ? [h.reason] : [])] };
  }).sort((a, b) => b.score - a.score || a.off - b.off);
  if (singles.length) {
    const [first, second] = singles, days = daysBetween(first.parts[0].date, date);
    const clear = !second || (first.strength === 2 && second.off > first.off);
    if (!clear || first.contested) for (const s of singles) { s.score = Math.min(s.score, 60); s.reasons.push("several"); }
    const dated = claimDates(payment.text).length ? first.strength === 2 : days >= 0 && days <= SURE_DAYS && open % 500 !== 0;
    return { options: singles.slice(0, 3).map(({ strength, off, contested, refused, ...s }) => s), sure: clear && !first.contested && !first.refused && dated };
  }
  const sums = findSums(open, near.filter((e) => fits.get(e).strength >= 1).slice(0, POOL)).map((parts) => {
    const far = Math.max(...parts.map((e) => daysBetween(e.date, date)));
    const score = 68 - (parts.length - 2) * 10 + (far <= 31 ? 6 : 0) - (parts.some((e) => e.date > date) ? 10 : 0);
    const hs = parts.map((e) => habit(e, habits)), against = hs.some((h) => h.points < 0), before = !against && hs.every((h) => h.reason === "before");
    return { parts, score: score + (against ? -15 : before ? 8 : 0), far, reasons: ["sum", ...(far <= 31 ? ["recent"] : []), ...(against ? ["refused"] : before ? ["before"] : [])] };
  }).sort((a, b) => b.score - a.score || a.far - b.far);
  if (sums.length > 1 || rivals) for (const s of sums) { s.score = Math.min(s.score, 50); s.reasons.push("several"); }
  return { options: sums.slice(0, 3).map(({ far, ...s }) => s), sure: false };
}

/** "47,35", "€ 47.35" or "47" as cents; null when the text is not an amount. */
export function amountOf(text) {
  const m = /^\s*€?\s*(\d{1,7})(?:[.,](\d{1,2}))?\s*$/.exec(String(text ?? ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
