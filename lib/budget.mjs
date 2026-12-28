// What is paid each month per category and sub-category, and what to set aside each month so yearly and irregular costs are
// covered. Built on the fixed costs (rhythm of payments) and the expected costs (letters and statements). Integer cents.

import { plain } from "./classify.mjs";
import { listExpected } from "./expected.mjs";
import { monthsBetween } from "./fixed.mjs";
import { own } from "./own.mjs";
import { fixedKey, recurring } from "./reports.mjs";

/** Categories of costs that come back and are worth setting money aside for; daily shopping is not one. */
export const BUDGET_CATEGORIES = ["housing", "utilities", "telecom", "insurance", "taxes", "health", "car", "fuel", "transport", "subscriptions", "sport", "education", "pets"];
// only the calendar year of the newest payment counts; earlier years say little about what things cost now
const YEAR = 12;
// bought again and again in small amounts: the year's total is put aside in equal monthly parts
const EVEN = new Set(["fuel"]);
const listed = (list, s) => list.includes(s.category) || list.includes(`${s.category}/${s.sub}`);

// the first pattern that matches wins; the text is the payee and description, lower case without accents
const SUBS = {
  car: [["parking", /parkeer|parking|garage.*parkeer|stadhuisgarage|q park|yellowbrick|parkmobile|interparking/], ["fines", /cjib/], ["road", /motorrijtuigen|\bmrb\b/], ["wash", /autowas|carwash|wasstraat/], ["garage", /garage|autobedrijf|autoservice|autobanden|banden|kwik ?fit|euromaster|profile tyre|carglass|autoschade|\bapk\b|onderhoud|reparatie/]],
  insurance: [["ownRisk", /eigen risico|eigen bijdrage|zorgnota/], ["car", /autoverzeker|autopolis|\bcasco\b|\banwb\b|voertuig/], ["health", /zorg|zilveren kruis|\bvgz\b|\bmenzis\b|\bdsw\b|\bonvz\b|\bsalland\b|\bcz\b/], ["home", /inboedel|opstal|aansprakelijk|woonverzeker/]],
  health: [["pharmacy", /apotheek|benu/], ["dentist", /tandarts|mondzorg/], ["optician", /optiek|opticien|specsavers/], ["physio", /fysio/], ["gp", /huisarts/]],
  taxes: [["road", /motorrijtuigen|\bmrb\b/], ["water", /waterschap|hoogheemraad/], ["municipal", /gemeente|belastingsamenwerking|sabewa|\bcocensus\b/], ["income", /belastingdienst/]],
  utilities: [["energy", /energie|stroom|\bgas\b|eneco|essent|vattenfall|greenchoice|warmte/], ["water", /vitens|brabant water|waternet|drinkwater|evides|dunea/]],
  telecom: [["mobile", /mobiel|mobile|simyo|vodafone|odido|lebara/], ["internet", /ziggo|internet|glasvezel/]],
  housing: [["service", /servicekosten/], ["rent", /huur|woning|wonen|vastgoed/]],
};

export function subOf(category, { merchant = "", description = "" }) {
  const text = plain(`${merchant} ${description}`);
  return SUBS[category]?.find(([id, re]) => re.test(text) || (id === "municipal" && own.municipalRe?.test(text)))?.[0] ?? "other";
}

/** The category and sub-category an expected cost without a linked payment belongs to. */
function placeOf(e) {
  if (e.kind === "rent") return ["housing", "rent"];
  if (e.kind === "service") return ["housing", "service"];
  if (e.kind === "energy") return ["utilities", "energy"];
  if (e.kind === "deductible") return ["insurance", "ownRisk"];
  if (e.kind === "insurance") return ["insurance", subOf("insurance", { merchant: e.payee })];
  if (e.kind === "levy") { const sub = subOf("taxes", { merchant: e.payee }); return ["taxes", sub === "other" ? "municipal" : sub]; }
  return ["otherSpending", "other"];
}

const monthOf = (date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
const PER_MONTH = { month: 1, quarter: 3, year: 12 };

/** @returns {{ months: string[], averageMonths: number, groups: any[], totalPaid: number, totalSetAside: number, totalOnHand: number }} */
export function budget(db, filter = {}) {
  const account = { account: filter.account, accounts: filter.accounts };
  const span = db.prepare("SELECT min(date) AS a, max(date) AS b FROM tx").get();
  if (!span.b) return { months: [], averageMonths: 0, groups: [], totalPaid: 0, totalSetAside: 0, totalOnHand: 0 };
  const newest = String(span.b), all = monthsBetween(String(span.a).slice(0, 7), newest.slice(0, 7));
  const months = all.filter((m) => m.startsWith(newest.slice(0, 4))), averageMonths = months.length, from = months[0];
  const at = new Map(months.map((m, i) => [m, i]));
  const marks = BUDGET_CATEGORIES.map(() => "?").join(",");
  const accounts = account.accounts?.length ? account.accounts.slice(0, 20).map(String) : account.account ? [String(account.account)] : [];
  const where = accounts.length ? ` AND account IN (${accounts.map(() => "?").join(",")})` : "";
  const list = db.prepare(`SELECT mkey, merchant, category, date, amount, net, description FROM tx_net WHERE kind IN ('expense', 'refund') AND category IN (${marks}) AND date >= ?${where} ORDER BY date, id`)
    .all(...BUDGET_CATEGORIES, `${from}-01`, ...accounts);

  const subs = new Map(), keys = new Map();
  const subFor = (category, sub) => {
    const id = `${category}/${sub}`;
    let s = subs.get(id);
    if (!s) subs.set(id, s = { category, sub, values: months.map(() => 0), total: 0, parts: new Map() });
    return s;
  };
  for (const r of list) {
    const s = subFor(r.category, subOf(r.category, r)), k = fixedKey(r), paid = -Number(r.net);
    const i = at.get(String(r.date).slice(0, 7));
    if (i !== undefined) { s.values[i] += paid; s.total += paid; }
    let p = s.parts.get(k);
    if (!p) s.parts.set(k, p = { name: r.merchant, sum: 0, months: new Set(), latest: 0, max: 0 });
    p.sum += paid; p.months.add(String(r.date).slice(0, 7));
    if (r.amount < 0) { p.latest = -Number(r.amount); p.max = Math.max(p.max, p.latest); }
    const main = keys.get(k) ?? new Map();
    main.set(s, (main.get(s) ?? 0) + 1); keys.set(k, main);
  }
  const mainSub = (k) => [...(keys.get(k) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];

  // a contract (a payment that repeats) sets aside its latest price spread over its rhythm
  const contracts = new Map();
  for (const x of recurring(db, account).items) {
    const c = contracts.get(x.k) ?? { perMonth: 0, sub: mainSub(x.k) };
    const part = c.sub?.parts.get(x.k);
    if (x.active) c.perMonth += Math.round(((part?.latest ?? x.amount) * (x.yearly / x.amount || 0)) / 12);
    contracts.set(x.k, c);
  }

  // what letters and statements say replaces what was seen for the same payment, or for the same kind of cost
  const expected = listExpected(db, account).rows.filter((e) => e.status !== "ended");
  const coveredKeys = new Set(), coveredSubs = new Set(), extra = [];
  const now = monthOf(newest);
  for (const e of expected) {
    const once = e.cadence === "once";
    if (once && e.from && e.from <= newest) continue;
    const [category, sub] = placeOf(e);
    const linked = e.kind !== "deductible" ? mainSub(e.k) : undefined;
    const s = linked ?? subFor(category, sub);
    const setAside = once ? Math.round(e.cents / Math.max(e.from ? monthOf(e.from) - now : YEAR, 1)) : Math.round(e.cents / PER_MONTH[e.cadence]);
    extra.push({ s, name: e.payee, setAside, full: e.cents });
    if (linked) coveredKeys.add(e.k);
    else if (!once) coveredSubs.add(s);
  }

  for (const s of subs.values()) {
    const items = [];
    let basis = "";
    const paidForYou = listed(own.employerPays, s), even = EVEN.has(s.category);
    if (!paidForYou && !coveredSubs.has(s)) {
      for (const [k, p] of s.parts) {
        if (coveredKeys.has(k)) continue;
        const c = contracts.get(k);
        const contract = !even && c && c.sub === s;
        // with less than a year of data, a cost paid now and then counts as a yearly one, not as one that comes back every few months
        const over = even || p.months.size * 2 > averageMonths ? averageMonths : Math.max(averageMonths, YEAR);
        const setAside = contract ? c.perMonth : Math.max(Math.round(p.sum / over), 0);
        if (contract) basis = "contract";
        else basis ||= "average";
        if (setAside) items.push({ name: p.name, setAside, full: contract ? p.latest : p.max });
      }
    }
    for (const e of extra) if (e.s === s && !paidForYou) { items.push({ name: e.name, setAside: e.setAside, full: e.full }); basis = "expected"; }
    items.sort((a, b) => b.setAside - a.setAside);
    // the same every month: from the total, so rounding per shop adds nothing
    s.setAside = even && basis === "average" ? Math.max(Math.round(s.total / averageMonths), 0) : items.reduce((t, x) => t + x.setAside, 0);
    // the whole bill is there when it comes, with one month more
    s.onHand = s.setAside && listed(own.keepOnHand, s) ? items.reduce((t, x) => t + x.full, 0) + s.setAside : 0;
    s.items = items.slice(0, 20).map(({ full, ...x }) => x);
    s.basis = paidForYou ? "employer" : basis;
  }

  const groups = new Map();
  for (const s of subs.values()) {
    if (!s.total && !s.setAside) continue;
    const g = groups.get(s.category) ?? { category: s.category, values: months.map(() => 0), total: 0, setAside: 0, onHand: 0, subs: [] };
    s.values.forEach((v, i) => { g.values[i] += v; });
    g.total += s.total; g.setAside += s.setAside; g.onHand += s.onHand;
    g.subs.push({ sub: s.sub, values: s.values, total: s.total, setAside: s.setAside, onHand: s.onHand, basis: s.basis, items: s.items });
    groups.set(s.category, g);
  }
  const out = [...groups.values()].sort((a, b) => b.setAside - a.setAside);
  for (const g of out) g.subs.sort((a, b) => b.setAside - a.setAside);
  return { months, averageMonths, groups: out, totalPaid: out.reduce((t, g) => t + g.total, 0), totalSetAside: out.reduce((t, g) => t + g.setAside, 0), totalOnHand: out.reduce((t, g) => t + g.onHand, 0) };
}
