// The fixed costs tab: per category and month (or year) in the chosen period, and price changes. Printable as a report.

import { tileView } from "/shared/js/parts.mjs";
import { printReport } from "/shared/js/report-sheet.mjs";
import { sortHead, sortRows } from "/shared/js/sort-head.mjs";
import { html } from "/shared/js/view.mjs";
import * as expected from "./app-expected.mjs";
import { hiddenList, noteCell, stateCell } from "./app-fixed-row.mjs";
import { categoryOf } from "./categories.mjs";
import { call, catName, catTag, date, eur, filterFor, periodText, toneClass } from "./ctx.mjs";
import { monthName } from "./format.mjs";
import { locale, t } from "./i18n.mjs";

export const load = async () => {
  const [costs, exp] = await Promise.all([call("/api/fixed", { filter: filterFor("fixed") }), expected.load()]);
  return { ...costs, expected: exp };
};

const columnName = (c) => (c.length === 7 ? monthName(c, locale()) : c);
const amount = (c) => (c ? eur(c) : "-");
const average = (d, total) => Math.round(total / (d.months || 1));
const columnTotals = (d) => d.columns.map((_, i) => d.merchants.reduce((sum, m) => sum + m.values[i], 0));

const sorts = {};
/** A sortable table: each row is { cls?, cells: [shown], keys: [sorted by] }; `foot` stays at the bottom. */
function table(name, head, rows, num, go, foot) {
  sorts[name] ??= { key: "", dir: 1 };
  const sorted = sortRows(rows, sorts[name], (r, k) => r.keys[Number(k.slice(1))]);
  const cls = (i) => (num(i) ? "num" : "");
  return html`<div class="table-wrap"><table class="sort-table">
    <thead><tr>${head.map((label, i) => sortHead({ key: `c${i}`, label, num: num(i), sort: sorts[name], onSort: (next) => { sorts[name] = next; go.draw(); } }))}</tr></thead>
    <tbody>${sorted.map((r) => html`<tr class=${r.cls || ""}>${r.cells.map((c, i) => html`<td class=${cls(i)}>${c}</td>`)}</tr>`)}</tbody>
    ${foot ? html`<tfoot><tr>${foot.map((c, i) => html`<td class=${cls(i)}>${c}</td>`)}</tr></tfoot>` : ""}</table></div>`;
}

function report(d) {
  const title = `${t("fixedTitle")} - ${periodText("fixed")}`, totals = columnTotals(d);
  printReport({
    file: title, title, subtitle: t("tagline"), meta: date(new Date().toISOString().slice(0, 10)),
    stats: [{ label: t("total"), value: eur(d.total), tone: "accent" }, { label: t("avgMonth"), value: eur(average(d, d.total)) }, { label: t("contracts"), value: String(d.merchants.length) }, ...(d.paidBack ? [{ label: t("pb.paidBackLabel"), value: eur(d.paidBack) }] : [])],
    sections: [
      ...(d.columns.length > 1 ? [{ title: t("overTime"), full: true, columns: { groups: totals.map((v, i) => ({ label: columnName(d.columns[i]), values: [v] })), series: [t("fixedTitle")] } }] : []),
      { title: t("perCategory"), full: true, table: { head: [t("category"), t("total"), t("avgMonth")], rows: d.categories.map((c) => [catName(c.category), eur(c.total), eur(average(d, c.total))]), foot: [t("total"), eur(d.total), eur(average(d, d.total))], num: [1, 2] } },
      { title: t("contracts"), full: true, table: { head: [t("merchant"), t("fx.whatFor"), t("category"), t("rhythm"), t("perYear"), t("total")], rows: d.merchants.map((m) => [m.merchant, m.note, catName(m.category), t(`cad.${m.cadence}`), eur(m.perYear), eur(m.total)]), foot: [t("total"), "", "", "", "", eur(d.total)], num: [4, 5] } },
      ...(d.changes.length ? [{ title: t("priceChanges"), full: true, table: { head: [t("date"), t("merchant"), t("was"), t("became")], rows: d.changes.slice(0, 20).map((c) => [date(c.date), c.merchant, eur(c.from), eur(c.to)]), num: [2, 3] } }] : []),
    ],
    footer: t("reportFooter"),
  });
}

export function view(d, go) {
  if (!d.merchants.length && !d.changes.length && !d.hidden?.length) return html`<section class="ui-card ui-card--pad"><p class="empty">${t("noMatch")}</p></section>${expected.view(d.expected, go)}`;
  const names = d.columns.map(columnName);
  const pick = (m) => html`<button type="button" class="btn btn--ghost btn--sm" data-no-translate @click=${() => go.pick({ merchant: m.mkey })}>${m.merchant}</button>`;
  const tile = (title, sub, tone, body) => tileView(title, body, { sub, cls: `ui-head-tone ui-tone--${tone}` });
  return html`<section class="ui-card ui-card--pad"><div class="split">
      <p><strong>${t("periodSummary", { total: eur(d.total), month: eur(average(d, d.total)) })}</strong>${d.paidBack ? html` · ${t("pb.paidBackTotal", { amount: eur(d.paidBack) })}` : ""}</p>
      <button type="button" class="btn" @click=${() => report(d)}>${t("reportPdf")}</button>
    </div></section>
    ${expected.view(d.expected, go)}
    ${tile(t("perCategory"), t("perCategorySub"), 1, table("categories", [t("category"), t("total"), t("avgMonth"), ...names],
      d.categories.map((c) => ({ cls: `ui-row-tone ${toneClass(c.category)}`, cells: [catTag(c.category), eur(c.total), eur(average(d, c.total)), ...c.values.map(amount)], keys: [catName(c.category), c.total, c.total, ...c.values] })), (i) => i > 0, go))}
    ${tile(t("contracts"), t("contractsSub"), 5, html`${table("contracts", [t("merchant"), t("fx.whatFor"), t("fx.group"), t("category"), t("rhythm"), t("lastPaid"), t("expected"), t("times"), t("fx.perMonth"), t("perYear"), t("total"), t("fx.status")],
      d.merchants.map((m) => ({ cls: `ui-row-tone ${toneClass(m.category)}`, cells: [pick(m), noteCell(m, go), t(`group.${categoryOf(m.category).group}`), catTag(m.category), t(`cad.${m.cadence}`), date(m.last), m.next ? date(m.next) : html`<span class="chip chip--warn">${m.state === "cancelled" ? t("fx.state.cancelled") : t("stopped")}</span>`, m.payments, eur(m.perMonth), eur(m.perYear), eur(m.total), stateCell(m, go)],
        keys: [m.merchant, m.note, categoryOf(m.category).group, catName(m.category), m.perYear, m.last, m.next, m.payments, m.perMonth, m.perYear, m.total, m.state] })), (i) => i >= 7 && i <= 10, go,
      [t("total"), "", "", "", "", "", "", "", eur(d.merchants.filter((m) => m.next).reduce((x, m) => x + m.perMonth, 0)), eur(d.merchants.filter((m) => m.next).reduce((x, m) => x + m.perYear, 0)), eur(d.total), ""])}${hiddenList(d.hidden, go)}`)}
    ${tile(t("priceChanges"), t("priceChangesSub"), 3, d.changes.length ? table("changes", [t("date"), t("merchant"), t("category"), t("was"), t("became"), t("difference")],
      d.changes.map((c) => ({ cls: `ui-row-tone ${toneClass(c.category)}`, cells: [date(c.date), c.merchant, catTag(c.category), eur(c.from), eur(c.to), (c.to > c.from ? "+" : "") + eur(c.to - c.from)], keys: [c.date, c.merchant, catName(c.category), c.from, c.to, c.to - c.from] })), (i) => i > 2, go) : html`<p class="empty">${t("nothingHere")}</p>`)}`;
}
