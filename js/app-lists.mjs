// The review queue and the recurring payments.

import { toast } from "/shared/js/feedback.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { sortHead, sortRows } from "/shared/js/sort-head.mjs";
import { html } from "/shared/js/view.mjs";
import { hiddenList, noteCell, stateCell } from "./app-fixed-row.mjs";
import { call, categoryPicker, catName, catTag, date, eur, filterFor, ruleText, signed, state, toneClass } from "./ctx.mjs";
import { t } from "./i18n.mjs";

export const loadReview = () => call("/api/review", { page: 0, size: 50, filter: filterFor("review") });
export const loadRecurring = () => call("/api/recurring", { filter: filterFor("recurring") });

const sorts = { review: { key: "", dir: 1 }, recurring: { key: "", dir: 1 } };
/** A sortable table of rows; each column is [key, label, number?, value, cell]. */
function table(name, cols, rows, go) {
  const sort = sorts[name];
  const value = (row, key) => cols.find((c) => c[0] === key)[3](row);
  return html`<div class="table-wrap"><table class="sort-table">
    <thead><tr>${cols.map(([key, label, num]) => sortHead({ key, label, num, sort, onSort: (next) => { sorts[name] = next; go.draw(); } }))}</tr></thead>
    <tbody>${sortRows(rows, sort, value).map((row) => html`<tr class=${`ui-row-tone ${toneClass(row.category)}`}>${cols.map(([, , num, , cell]) => html`<td class=${num ? "num" : ""}>${cell(row)}</td>`)}</tr>`)}</tbody></table></div>`;
}
const merchantButton = (row, go) => html`<button type="button" class="btn btn--ghost btn--sm" data-no-translate @click=${() => go.pick({ merchant: row.mkey })}>${row.merchant || "-"}</button>`;

export function reviewView(d, go) {
  const choose = async (g, category) => {
    try {
      // a row without a merchant name cannot be remembered: only that one changes
      const out = await call("/api/categorise", { id: g.id, category, remember: !!g.mkey });
      toast(t("applied", { n: out.applied }), { tone: "good" });
    } catch (e) { toast(e.message, { tone: "bad" }); }
    go.refresh();
  };
  const cols = [
    ["merchant", t("merchant"), false, (g) => g.merchant, (g) => merchantButton(g, go)],
    ["sum", t("total"), true, (g) => g.sum, (g) => signed(g.sum, "")],
    ["n", t("times"), true, (g) => g.n, (g) => g.n],
    ["last", t("lastPaid"), false, (g) => g.last, (g) => date(g.last)],
    ["why", t("why"), false, (g) => ruleText(g.rule, g.merchant), (g) => html`<span class="small muted">${ruleText(g.rule, g.merchant)}</span>`],
    ["category", t("category"), false, (g) => catName(g.category), (g) => categoryPicker({ id: `review-${g.id}`, value: "", placeholder: t("choose"), onPick: (id) => choose(g, id) })],
  ];
  const body = d.groups.length ? html`<p class="small muted">${t("reviewLeft", { n: d.total })}</p>${table("review", cols, d.groups, go)}`
    : html`<p class="empty">${state.meta.accounts.length ? t("reviewDone") : t("empty")}</p>`;
  return tileView(t("reviewTitle"), body, { sub: t("reviewSub"), cls: "ui-head-tone ui-tone--6" });
}

export function recurringView(d, go) {
  const cols = [
    ["merchant", t("merchant"), false, (r) => r.merchant, (r) => merchantButton(r, go)],
    ["note", t("fx.whatFor"), false, (r) => r.note, (r) => noteCell(r, go)],
    ["paid", t("paidInPeriod"), true, (r) => r.paid, (r) => html`${eur(r.paid)} <span class="small muted">(${r.times}x)</span>`],
    ["category", t("category"), false, (r) => catName(r.category), (r) => catTag(r.category)],
    ["sub", t("subscription"), false, (r) => r.sub, (r) => (r.sub ? t("yes") : "")],
    ["cadence", t("rhythm"), false, (r) => r.yearly / (r.amount || 1), (r) => t(`cad.${r.cadence}`)],
    ["amount", t("amount"), true, (r) => r.amount, (r) => eur(r.amount)],
    ["yearly", t("perYear"), true, (r) => r.yearly, (r) => eur(r.yearly)],
    ["last", t("lastPaid"), false, (r) => r.last, (r) => date(r.last)],
    ["next", t("expected"), false, (r) => (r.active ? r.next : ""), (r) => (r.active ? date(r.next) : html`<span class="chip chip--warn">${r.state === "cancelled" ? t("fx.state.cancelled") : t("stopped")}</span>`)],
    ["times", t("times"), true, (r) => r.count, (r) => r.count],
    ["state", t("fx.status"), false, (r) => r.state, (r) => stateCell(r, go)],
  ];
  const body = d.items.length ? html`<p><strong>${t("yearlyTotal", { amount: eur(d.yearly) })}</strong> · ${t("paidInPeriod")}: <strong>${eur(d.paid)}</strong></p>${table("recurring", cols, d.items, go)}`
    : html`<p class="empty">${t("recurringNone")}</p>`;
  return tileView(t("recurringTitle"), html`${body}${hiddenList(d.hidden, go)}`, { sub: t("recurringSub"), cls: "ui-head-tone ui-tone--5" });
}
