import assert from "node:assert/strict";
import { test } from "node:test";
import { CATEGORIES, CODES, kindOf } from "../js/categories.mjs";
import { STRINGS } from "../js/i18n-strings.mjs";
import { classify, cleanName, findMerchant, merchantKey } from "../lib/classify.mjs";
import { MERCHANTS } from "../lib/merchants.mjs";

const ctx = { own: new Set(["NL00TEST0000000001", "NL00TEST0000000002"]), memory: new Map() };
const tx = (o) => ({ account: "NL00TEST0000000001", amount: -1000, code: "bc", name: "", ultimateName: "", initiatorName: "", description: "", counterIban: "", returnReason: "", ...o });
const run = (o, c = ctx) => classify(tx(o), c);

test("shop names are cleaned and give one key per chain", () => {
  assert.equal(cleanName("Albert Heijn 1234 AMSTERDAM"), "Albert Heijn");
  assert.equal(cleanName("Fictieshop via Mollie"), "Fictieshop");
  assert.equal(cleanName("CCV*Fictieshop B.V."), "Fictieshop");
  assert.equal(merchantKey("Albert Heijn 1000"), merchantKey("ALBERT HEIJN 1001"));
});
test("known merchants and compound words", () => {
  assert.equal(run({ name: "Albert Heijn 1000" }).category, "groceries");
  assert.equal(run({ name: "Buurtbakkerij Fictie" }).category, "groceries");
  assert.equal(run({ name: "Onbekend", description: "Netflix maand" }).category, "subscriptions");
  assert.equal(findMerchant("Winkeltje Zonder Naam"), null);
  assert.equal(run({ name: "Winkeltje Zonder Naam" }).rule, "noRule");
});
test("transfers between own accounts are not spending", () => {
  const out = run({ counterIban: "NL00TEST0000000002", code: "bg", name: "J. Voorbeeld" });
  assert.deepEqual([out.category, out.kind, out.rule], ["transfer", "transfer", "ownAccount"]);
  assert.equal(run({ code: "tb" }).kind, "transfer");
});
test("refunds reduce spending in the category of the shop", () => {
  const out = run({ name: "bol.com", amount: 3499, code: "cb" });
  assert.deepEqual([out.category, out.kind, out.rule], ["shopping", "refund", "refundMerchant"]);
  assert.equal(run({ name: "Fictie", amount: 500, description: "Retour aankoop" }).kind, "refund");
  assert.equal(run({ name: "Fictie", amount: 500 }, { ...ctx, spendMerchants: new Set(["fictie"]) }).rule, "refundSeen");
  assert.equal(run({ name: "Fictie", amount: 500 }).kind, "income");
});
test("codes and words decide cash, salary and benefits", () => {
  assert.equal(run({ code: "ga" }).category, "cash");
  assert.equal(run({ code: "sb", amount: 100, name: "Werk" }).category, "salary");
  assert.equal(run({ code: "cb", amount: 100, name: "Werk", description: "Salaris mei" }).category, "salary");
  assert.equal(run({ code: "cb", amount: 100, name: "Uitkering Instantie" }).category, "benefits");
  assert.equal(run({ code: "db", description: "Kosten Rabo pakket" }).category, "fees");
});
test("a remembered merchant wins over the rules", () => {
  const out = run({ name: "Albert Heijn 1000" }, { ...ctx, memory: new Map([["albert heijn", "gifts"]]) });
  assert.deepEqual([out.category, out.rule], ["gifts", "remembered"]);
});
test("every rule, category and code has its words in both languages", () => {
  for (const lang of ["en", "nl"]) {
    for (const c of CATEGORIES) assert.ok(STRINGS[lang].cat[c.id], `${lang} cat.${c.id}`);
    for (const c of CODES) assert.ok(STRINGS[lang].code[c], `${lang} code.${c}`);
  }
  for (const m of MERCHANTS) assert.ok(CATEGORIES.some((c) => c.id === m.category) && m.word.trim(), m.word);
  assert.equal(kindOf("salary", 5), "income");
  assert.equal(kindOf("groceries", 5), "refund");
  assert.equal(kindOf("savings", -5), "transfer");
});
