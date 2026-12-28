// The set-aside tab: what was paid per month per category and sub-category, and what to put by each month so yearly and
// irregular costs are covered. The server does the sums (lib/budget.mjs); this draws them.

import { tileView } from "/shared/js/parts.mjs";
import { html } from "/shared/js/view.mjs";
import { call, catName, catTag, eur, filterFor, toneClass } from "./ctx.mjs";
import { monthName } from "./format.mjs";
import { locale, t } from "./i18n.mjs";

export const load = () => call("/api/budget", { filter: filterFor("fixed") });

const amount = (c) => (c ? eur(c) : "-");
const nameOf = (category, sub) => (sub === "other" ? t("bg.sub.other") : t(`bg.sub.${category === "insurance" && sub === "health" ? "zorg" : category === "insurance" && sub === "car" ? "autoInsurance" : sub}`));

function rows(g) {
  return html`<tr class=${`ui-row-tone ${toneClass(g.category)}`}>
      <th scope="row">${catTag(g.category)}</th>${g.values.map((v) => html`<td class="num">${amount(v)}</td>`)}
      <td class="num"><strong>${eur(g.total)}</strong></td><td class="num"><strong>${eur(g.setAside)}</strong></td><td class="num"><strong>${amount(g.onHand)}</strong></td><td></td></tr>
    ${g.subs.map((s) => html`<tr>
      <td>${nameOf(g.category, s.sub)}${s.items.length ? html`<br><small data-no-translate title=${s.items.map((x) => `${x.name}: ${eur(x.setAside)}`).join("\n")}>${s.items.slice(0, 3).map((x) => x.name).join(", ")}${s.items.length > 3 ? ` +${s.items.length - 3}` : ""}</small>` : ""}</td>
      ${s.values.map((v) => html`<td class="num">${amount(v)}</td>`)}
      <td class="num">${amount(s.total)}</td><td class="num">${amount(s.setAside)}</td><td class="num">${amount(s.onHand)}</td>
      <td>${s.basis ? html`<span class="chip">${t(`bg.basis.${s.basis}`)}</span>` : ""}</td></tr>`)}`;
}

export function view(d) {
  if (!d.groups.length) return html`<section class="ui-card ui-card--pad"><p class="empty">${t("noMatch")}</p></section>`;
  const totals = d.months.map((_, i) => d.groups.reduce((sum, g) => sum + g.values[i], 0));
  const summary = html`<section class="ui-card ui-card--pad"><p><strong>${t("bg.summary", { month: eur(d.totalSetAside), year: eur(d.totalSetAside * 12) })}</strong></p>
    ${d.totalOnHand ? html`<p>${t("bg.onHandSummary", { amount: eur(d.totalOnHand) })}</p>` : ""}
    <p class="hint">${t("bg.how", { n: d.averageMonths })}</p></section>`;
  const table = html`<div class="table-wrap"><table class="ui-table">
    <thead><tr><th>${t("category")}</th>${d.months.map((m) => html`<th class="num">${monthName(m, locale())}</th>`)}<th class="num">${t("total")}</th><th class="num">${t("bg.setAside")}</th><th class="num">${t("bg.onHand")}</th><th>${t("bg.basisHead")}</th></tr></thead>
    <tbody>${d.groups.map(rows)}</tbody>
    <tfoot><tr><td>${t("total")}</td>${totals.map((v) => html`<td class="num">${amount(v)}</td>`)}<td class="num">${eur(d.totalPaid)}</td><td class="num">${eur(d.totalSetAside)}</td><td class="num">${amount(d.totalOnHand)}</td><td></td></tr></tfoot></table></div>`;
  return html`${summary}${tileView(t("bg.title"), table, { sub: t("bg.lead"), cls: "ui-head-tone ui-tone--6" })}`;
}
