// Deterministic categorisation. Every result carries the rule that decided it (and the word that matched), so the page can say why.

import { CATEGORY_IDS, kindOf, typeOf } from "../js/categories.mjs";
import { findLookup } from "./lookup.mjs";
import { isEmployer } from "./employer-match.mjs";
import { MERCHANTS } from "./merchants.mjs";
import { own } from "./own.mjs";

export const plain = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Payment middlemen: the real shop is usually in the description, so their name is not a merchant. */
const PROCESSOR = /\b(mollie|adyen|buckaroo|stripe|paypal|multisafepay|pay nl|sisow|ccv|worldline|sumup|zettle|tikkie)\b/;
/** Middlemen whose own name says nothing: the looked-up shop is searched in the description instead. */
const VIA = /\b(mollie|adyen|buckaroo|stripe|multisafepay|pay nl|stichting pay n|paypro|sisow|worldline|ingenico|ppro|cm payments|icepay|worldpay)\b/;
const PREFIX = /^(bck|ccv|zettle|sumup|sq|pay nl|tnx)\b\s*[*]?\s*/i;

/** The name of the shop as shown: no card-terminal prefixes, store numbers or "via <processor>". */
export function cleanName(name) {
  let s = String(name ?? "").replace(/\s+/g, " ").trim().replace(PREFIX, "");
  s = s.replace(/\s+(via|by|p\/a)\s+(stichting\s+)?(mollie|adyen|buckaroo|stripe|multisafepay|pay\.nl|paypal)\b.*$/i, "");
  s = s.replace(/^(stichting\s+)?(mollie|adyen|buckaroo|pay\.nl)\s*[*:-]\s*/i, "").replace(/^paypal\s*[*:]\s*/i, "");
  s = s.replace(/\s+(b\.?v\.?|n\.?v\.?)$/i, "").replace(/\s+\d{3,}(\s.*)?$/, "").trim();
  return s.slice(0, 80) || String(name ?? "").trim().slice(0, 80);
}
/** The key a remembered choice is stored under. */
export const merchantKey = (name) => plain(cleanName(name)).replace(/\b\d+\b/g, "").replace(/\s+/g, " ").trim();

let cache = [], cachedFor = null;
/** Your own words first, then the public list. */
const merchants = () => {
  if (cachedFor !== own) { cachedFor = own; cache = [...own.merchants, ...MERCHANTS].map((m) => ({ ...m, needle: ` ${plain(m.word)} ` })); }
  return cache;
};
// Dutch names are often one compound word ("Buurtbakkerij", "Tandartspraktijk"): these stems count inside a word too.
/** @type {[string, RegExp][]} */
const STEMS = [
  ["groceries", /bakker|slager|supermarkt|slijter|groenteboer|kaasboer|kaaswinkel/], ["health", /apotheek|tandarts|huisarts|fysiotherap|mondzorg|optiek|opticien/],
  ["eatingOut", /restaurant|eetcafe|brasserie|pizzeria|snackbar|cafetaria|lunchroom|broodje|koffie/], ["personalCare", /kapsalon|kapper|drogist|barbier/],
  ["fuel", /tankstation/], ["car", /autobedrijf|autogarage|garagebedrijf|autobanden/], ["car", /parkeer|parking|autowas|autoservice/], ["home", /tuincentrum|bouwmarkt|meubel|bloem/], ["transport", /rijwiel|fietsen/],
  ["clothing", /kledingwinkel/], ["shopping", /boekhandel|juwelier|speelgoed/], ["travel", /hotel|hostel|camping/], ["pets", /dierenkliniek|dierenarts|dierenwinkel/],
  ["sport", /sportschool|zwembad|sportcentrum/], ["eatingOut", /afhaal|sushi|noodle|gyros|tapas|gastronomia|stadscafe|sportcafe|foodtruck|ristorante|trattoria|snacks\b|restaurang|pancake|pannenkoek/],
  ["groceries", /supermercado|supermerc|alimentacion|kaufland|edeka|carrefour|intermarche|fruithandel|\bica kvantum|\bica supermarket|netto marken/],
  ["shopping", /kringloop|platenwinkel/], ["car", /parkeren|stadhuisgarage|raststatte|raststaette|rasthaus/], ["entertainment", /bowling|theater|festival|ticketing|poppodium/], ["housing", /woningbouw|woonstichting|woningstichting|vastgoedverhuur/], ["insurance", /verzeker|assurant/],
];
export function findMerchant(text) {
  const hay = ` ${plain(text)} `;
  const hit = merchants().find((m) => hay.includes(m.needle));
  if (hit) return hit;
  for (const [category, re] of STEMS) { const m = re.exec(hay); if (m) return { category, word: m[0] }; }
  return null;
}

const SALARY = /\b(salaris|salary|loon|payroll|vakantiegeld|nettoloon)\b/;
// money from the government: allowances (toeslagen), child benefit, subsidies and tax refunds
const GOVERNMENT = /\b(belastingdienst|toeslagen|toeslag|zorgtoeslag|huurtoeslag|kinderopvangtoeslag|kinderbijslag|kindgebonden|svb|sociale verzekeringsbank|teruggaaf|teruggave|voorlopige aanslag|subsidie|tegemoetkoming)\b/;
// a payment (or money back) that belongs to a running subscription
const SUBSCRIPTION = /\b(abonnement|abonnementen|subscription|lidmaatschap|contributie|netflix|spotify|disney|videoland|youtube|hbo|viaplay|prime video|icloud|patreon|storytel|basic fit)\b/;
const REFUND = /\b(retour|terugboeking|terugbetaling|restitutie|refund|storno|stornering|creditnota)\b/;

/**
 * @param {any} t a parsed row (code, amount, name, description, counterIban, ...)
 * @param {{ own: Set<string>, memory: Map<string, string>, spendMerchants?: Set<string> }} ctx
 * @returns {{ category: string, kind: string, rule: string, detail: string, merchant: string, key: string, sub: number }}
 */
export function classify(t, ctx) {
  const rawName = t.name || t.ultimateName || "";
  const shown = cleanName(rawName || (["ga", "gb"].includes(t.code) ? "ATM" : t.description.slice(0, 40)));
  const key = merchantKey(rawName) || plain(shown).slice(0, 80);
  const looked = findLookup(key, t.amount) ?? (VIA.test(plain(rawName)) ? findLookup(t.description, t.amount) : null);
  const merchant = looked?.name ?? shown;
  const text = plain(`${t.name} ${t.ultimateName} ${t.initiatorName} ${t.description}`);
  const done = (category, rule, detail = "") => ({
    category, kind: kindOf(category, t.amount), rule, detail, merchant, key,
    sub: Number(typeOf(category) !== "move" && (category === "subscriptions" || SUBSCRIPTION.test(text))),
  });
  const credit = t.amount > 0;

  if (t.counterIban && t.counterIban !== t.account && ctx.own.has(t.counterIban)) return done("transfer", "ownAccount");
  // a declaration paid out is money back for costs, never income, whatever is remembered for the payer
  if (credit && isEmployer({ name: t.name, ultimateName: t.ultimateName })) {
    if (/\breisdecl/.test(text)) return done("travelClaim", "travelDeclaration");
    if (/\bdecl overige/.test(text)) return done("workClaim", "workDeclaration");
  }
  const remembered = ctx.memory.get(key);
  if (remembered && CATEGORY_IDS.has(remembered)) return done(remembered, "remembered", merchant);
  if (t.code === "tb") return done("transfer", "codeTransfer", "tb");
  if ((t.code === "ga" || t.code === "gb" || t.code === "kh") && !credit) return done("cash", "codeCash", t.code);
  if (credit) {
    if (SALARY.test(text) || t.code === "sb") return done("salary", t.code === "sb" ? "codeSalary" : "wordSalary", t.code === "sb" ? "sb" : SALARY.exec(text)[1]);
    const benefit = own.benefitRe.exec(text);
    if (benefit) return done("benefits", "wordBenefit", benefit[1]);
    const gov = GOVERNMENT.exec(text) ?? /\b(gemeente|rijksdienst)\b/.exec(plain(t.name));
    if (gov) return done("government", "wordGovernment", gov[1]);
    if (/\b(creditrente|rente)\b/.test(text) && !t.counterIban) return done("interest", "wordInterest", "rente");
  }
  // bank costs have no counterparty
  if (!credit && t.code === "db" && !t.counterIban && /\b(kosten|pakket|rabo)\b/.test(text)) return done("fees", "bankCosts", "db");

  if (looked) return done(looked.category, "lookup", merchant);

  // the name first, the description second: a shop paid through a middleman is named in the description
  const hit = findMerchant(`${t.name} ${t.ultimateName} ${t.initiatorName}`) ?? findMerchant(t.description);
  if (hit) {
    if (credit && typeOf(hit.category) === "spend") return done(hit.category, "refundMerchant", hit.word);
    if (!credit && typeOf(hit.category) === "income") return done("uncategorised", "noRule");
    return done(hit.category, "merchantWord", hit.word);
  }
  if (credit && (t.returnReason || REFUND.test(text))) return done("otherSpending", "refundWord", REFUND.exec(text)?.[1] ?? "return");
  if (credit) {
    if (ctx.spendMerchants?.has(key) && !PROCESSOR.test(plain(rawName))) return done("otherSpending", "refundSeen", merchant);
    return done("otherIncome", "incoming");
  }
  return done("uncategorised", "noRule");
}

/** Rules that are a guess: these rows wait in the review queue until the owner decides. */
export const REVIEW_RULES = new Set(["noRule", "incoming", "refundSeen", "refundWord"]);
