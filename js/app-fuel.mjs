// The fuel tab: travel reimbursement on the payslips against fuel paid from the bank, per month, and which payments are fuel.

import { toast } from "/shared/js/feedback.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html, live } from "/shared/js/view.mjs";
import { call, catName, date, eur } from "./ctx.mjs";
import { locale, t } from "./i18n.mjs";

let open = null, words = "", rows = null;

export function reset() { open = null; words = ""; rows = null; }
export const load = () => call("/api/fuel/months");

const month = (ym) => new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z"));
const share = (reimbursed, fuel) => (fuel > 0 ? new Intl.NumberFormat(locale(), { style: "percent" }).format(reimbursed / fuel) : "-");

async function fetchRows(go) {
  const asked = open;
  try { const out = await call("/api/fuel/month", { month: asked, q: words }); if (asked === open) rows = out.items; }
  catch (e) { toast(e.message, { tone: "bad" }); }
  go.draw();
}

async function mark(go, id, on) {
  try { await call("/api/fuel/mark", { id, on }); } catch (e) { toast(e.message, { tone: "bad" }); }
  await fetchRows(go);
  go.refresh();
}

function payments(go) {
  return html`<div class="ui-stack">
    <form class="filters cluster cluster--end" @submit=${(e) => { e.preventDefault(); words = e.target.elements.q.value; rows = null; go.draw(); fetchRows(go); }}>
      <label class="field"><span class="field__label">${t("search")}</span><input class="input" type="search" name="q" maxlength="60" placeholder=${t("searchHint")} .value=${live(words)}></label>
      <button class="btn btn--sm" type="submit">${t("search")}</button></form>
    ${!rows ? html`<p class="small muted" role="status">${t("loading")}</p>` : !rows.length ? html`<p class="empty">${t("fu.noPayments")}</p>` : html`
    <div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("fu.isFuel")}</th><th>${t("date")}</th><th>${t("merchant")}</th><th>${t("category")}</th><th class="num">${t("amount")}</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr><td><input type="checkbox" aria-label=${`${t("fu.isFuel")}: ${r.merchant} ${date(r.date)}`} .checked=${live(r.fuel)} @change=${(e) => mark(go, r.id, e.target.checked)}></td>
        <td>${date(r.date)}</td><td data-no-translate>${r.merchant}</td><td>${catName(r.category)}</td><td class="num">${eur(r.cents)}</td></tr>`)}</tbody></table></div>`}
  </div>`;
}

export function view(d, go) {
  const toggle = (m) => { open = open === m ? null : m; words = ""; rows = null; go.draw(); if (open) fetchRows(go); };
  const body = d.items.length ? html`
    <p>${t("fu.total", { reimbursed: eur(d.totals.reimbursed), fuel: eur(d.totals.fuel), share: share(d.totals.reimbursed, d.totals.fuel) })}</p>
    <div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("ps.month")}</th><th class="num">${t("ps.f.travel")}</th><th class="num">${t("fu.spent")}</th><th class="num">${t("fu.covered")}</th><th class="num">${t("fu.difference")}</th><th></th></tr></thead>
      <tbody>${d.items.map((m) => html`<tr><td>${month(m.month)}</td><td class="num">${m.payslips ? eur(m.reimbursed) : t("fu.noSlip")}</td><td class="num">${eur(m.fuel)}</td>
        <td class="num">${m.payslips ? share(m.reimbursed, m.fuel) : "-"}</td><td class="num">${m.payslips ? eur(m.reimbursed - m.fuel) : "-"}</td>
        <td><button class="btn btn--sm btn--ghost" type="button" aria-expanded=${String(open === m.month)} @click=${() => toggle(m.month)}>${open === m.month ? t("close") : t("fu.payments")}</button></td></tr>`)}</tbody></table></div>
    ${open ? html`<h3>${month(open)}</h3>${payments(go)}` : ""}` : html`<p class="empty">${t("fu.none")}</p>`;
  return tileView(t("fu.title"), body, { sub: t("fu.sub") });
}
