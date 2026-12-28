// The overview tab: totals, categories, months and merchants.

import { barList } from "/shared/js/bar-list.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html } from "/shared/js/view.mjs";
import { categoryOf } from "./categories.mjs";
import { call, catName, eur, filterFor, state, toneClass } from "./ctx.mjs";
import { monthName } from "./format.mjs";
import { locale, t } from "./i18n.mjs";
import { reportBar } from "./report.mjs";

export const load = () => call("/api/overview", { filter: filterFor("overview") });

const stat = (label, value, note = "", cls = "") => html`<div class="stat"><div class="stat__label">${label}</div><div class=${`stat__value ${cls}`}>${value}</div>${note ? html`<div class="small muted">${note}</div>` : ""}</div>`;
const tile = (title, sub, tone, body) => tileView(title, body, { sub, cls: `ui-head-tone ui-tone--${tone}` });
const named = (id, text) => html`<span aria-hidden="true">${categoryOf(id).icon}</span> ${text}`;

/** @param {any} d @param {{ pick: (filter: object, when?: object) => void }} go */
export function view(d, go) {
  if (!d.count) return html`<section class="ui-card ui-card--pad"><p>${state.meta.accounts.length ? t("noMatch") : t("empty")}</p></section>`;
  const none = html`<p class="empty">${t("nothingHere")}</p>`;
  const total = d.categories.reduce((s, c) => s + Math.max(c.spent, 0), 0) || 1;
  const cats = d.categories.map((c) => ({ id: c.category, cls: toneClass(c.category), label: named(c.category, catName(c.category)), values: [{ value: c.spent, text: `${eur(c.spent)} · ${Math.round((c.spent / total) * 100)}%`, tone: "" }] }));
  const months = [...d.months].reverse().map((m) => ({ month: m.month, label: monthName(m.month, locale()), values: [
    { value: m.income, text: eur(m.income), tone: "good", name: t("income") }, { value: m.spending, text: eur(m.spending), tone: "bad", name: t("spending") }] }));
  const merchants = d.merchants.map((m) => ({ id: m.mkey, cls: toneClass(m.category), label: named(m.category, m.merchant), values: [{ value: m.spent, text: `${eur(m.spent)} (${m.n}x)`, tone: "" }] }));
  const incomes = d.incomes.map((c) => ({ id: c.category, cls: toneClass(c.category), label: named(c.category, catName(c.category)), values: [{ value: c.amount, text: eur(c.amount), tone: "good" }] }));
  return html`${reportBar()}<div class="stats">
      ${stat(t("income"), `+${eur(d.income)}`, "", "ui-amount--in")}
      ${stat(t("spending"), eur(d.spending), d.refunds ? t("refundsIncluded", { amount: eur(d.refunds) }) : "", "ui-amount--out")}
      ${stat(t("net"), eur(d.net), t("count", { n: d.count }), d.net < 0 ? "ui-amount--out" : "ui-amount--in")}
      ${d.forOthers ? stat(t("fr.category"), eur(d.forOthers), t("fr.categoryNote")) : ""}
      ${d.paidBack ? stat(t("pb.paidBackLabel"), eur(d.paidBack), t("pb.paidBackNote", { gross: eur(d.grossSpending) })) : ""}
      ${stat(t("moved"), eur(d.moved), t("movedNote"), "ui-amount--move")}
    </div>
    ${tile(t("byCategory"), t("byCategorySub"), 3, cats.length ? barList({ label: t("byCategory"), items: cats, onPick: (i) => go.pick({ category: i.id }) }) : none)}
    ${tile(t("byMonth"), t("byMonthSub"), 1, months.length ? barList({ label: t("byMonth"), items: months, onPick: (i) => go.pick({}, { mode: "month", at: i.month }) }) : none)}
    ${tile(t("byMerchant"), t("byMerchantSub"), 4, merchants.length ? barList({ label: t("byMerchant"), items: merchants, onPick: (i) => go.pick({ merchant: i.id }) }) : none)}
    ${incomes.length ? tile(t("incomeFrom"), "", 2, barList({ label: t("incomeFrom"), items: incomes, onPick: (i) => go.pick({ category: i.id }) })) : ""}`;
}
