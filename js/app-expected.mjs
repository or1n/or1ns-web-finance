// Expected fixed costs in the fixed costs tab: what a letter or contract says next to what was paid. The server compares;
// this draws the list, the form and the suggestions from the Documents archive, which count only after "save".

import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html, live } from "/shared/js/view.mjs";
import { send } from "./app-payback-ui.mjs";
import { call, date, eur, filterFor, state } from "./ctx.mjs";
import { t } from "./i18n.mjs";

const KINDS = ["rent", "service", "insurance", "levy", "energy", "deductible", "other"];
const CADENCES = ["month", "quarter", "year", "once"];
const CHIP = { matches: "chip--good", differs: "chip--warn", unpaid: "chip--bad" };

// the form and the suggestions belong to the profile they were opened in
const ui = { profile: "", form: null, found: null };
const mine = () => { if (ui.profile !== state.profile) Object.assign(ui, { profile: state.profile, form: null, found: null }); };

export const load = () => call("/api/expected", { filter: filterFor("fixed") });

const asText = (cents) => (cents ? (cents / 100).toFixed(2).replace(".", ",") : "");
/** "1.234,56", "1234,56" or "1234.56" in cents; 0 when it is not an amount. */
function toCents(text) {
  const s = String(text).replace(/[€\s]/g, ""), plain = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Math.round(Number(plain) * 100) : 0;
}

function open(go, values) {
  ui.form = { id: 0, key: "", kind: "rent", payee: "", amount: "", cadence: "month", from: "", to: "", k: "", ...values };
  go.draw();
}

async function save(go) {
  const f = ui.form, cents = toCents(f.amount);
  if (!cents || !f.payee.trim()) return toast(t("ex.needValues"), { tone: "bad" });
  const body = { kind: f.kind, payee: f.payee.trim(), cents, cadence: f.cadence, from: f.from, to: f.to, k: f.k, ...(f.id ? { id: f.id } : {}), ...(f.key ? { key: f.key } : {}) };
  if (await send(go, "/api/expected/save", body)) {
    ui.form = null;
    if (ui.found) ui.found = ui.found.filter((s) => s.key !== f.key);
    go.draw();
  }
}

async function remove(go, row) {
  if (!(await ask({ title: t("ex.deleteTitle"), text: t("ex.deleteText", { payee: row.payee }), ok: t("ex.delete"), cancel: t("cancel"), tone: "danger" }))) return;
  await send(go, "/api/expected/delete", { id: row.id });
}

async function look(go) {
  try { ui.found = (await call("/api/expected/suggest")).items; }
  catch (e) { toast(e.message, { tone: "bad" }); }
  go.draw();
}

async function dismiss(go, key) {
  if (!(await send(go, "/api/expected/dismiss", { key }))) return;
  ui.found = ui.found.filter((s) => s.key !== key);
  go.draw();
}

function form(d, go) {
  const f = ui.form, set = (name) => (e) => { f[name] = e.target.value; };
  const field = (label, control) => html`<label class="field"><span class="field__label">${label}</span>${control}</label>`;
  const select = (name, options) => html`<select class="select" .value=${live(f[name])} @change=${set(name)}>${options.map(([v, label]) => html`<option value=${v} ?selected=${f[name] === v}>${label}</option>`)}</select>`;
  const input = (name, type, extra = "") => html`<input type=${type} inputmode=${extra} maxlength="80" .value=${live(f[name])} @input=${set(name)}>`;
  return html`<form class="form-grid" @submit=${(e) => { e.preventDefault(); save(go); }}>
    ${field(t("ex.kind"), select("kind", KINDS.map((k) => [k, t(`ex.kinds.${k}`)])))}
    ${field(t("ex.payee"), input("payee", "text"))}
    ${field(t("ex.amount"), input("amount", "text", "decimal"))}
    ${field(t("ex.cadence"), select("cadence", CADENCES.map((c) => [c, t(`ex.cadences.${c}`)])))}
    ${field(t("ex.from"), input("from", "date"))}
    ${field(t("ex.to"), input("to", "date"))}
    ${field(t("ex.link"), select("k", [["", t("ex.noLink")], ...d.links.map((l) => [l.k, l.merchant])]))}
    <div class="cluster"><button type="submit" class="btn btn--primary">${t("ex.save")}</button><button type="button" class="btn btn--ghost" @click=${() => { ui.form = null; go.draw(); }}>${t("cancel")}</button></div>
  </form>`;
}

const when = (row) => [row.from ? t("ex.since", { date: date(row.from) }) : "", row.to ? t("ex.until", { date: date(row.to) }) : ""].filter(Boolean).join(" ");

function table(d, go) {
  if (!d.rows.length) return html`<p class="empty">${t("ex.empty")}</p>`;
  const month = d.rows.reduce((sum, r) => sum + (r.status === "ended" ? 0 : r.perMonth), 0);
  return html`<div class="table-wrap"><table class="ui-table">
    <thead><tr><th>${t("ex.kind")}</th><th>${t("ex.payee")}</th><th class="num">${t("ex.expected")}</th><th class="num">${t("fx.perMonth")}</th><th class="num">${t("ex.paid")}</th><th class="num">${t("difference")}</th><th>${t("ex.status")}</th><th>${t("ex.source")}</th><th></th></tr></thead>
    <tbody>${d.rows.map((r) => html`<tr>
      <td>${t(`ex.kinds.${r.kind}`)}</td>
      <td><span data-no-translate>${r.payee}</span>${r.merchant && r.merchant !== r.payee ? html`<br><small data-no-translate>${r.merchant}</small>` : ""}</td>
      <td class="num">${eur(r.cents)} <small>${t(`ex.cadences.${r.cadence}`)}</small>${r.from || r.to ? html`<br><small>${when(r)}</small>` : ""}${r.together ? html`<br><small>${t("ex.together", { amount: eur(r.together) })}</small>` : ""}</td>
      <td class="num">${r.perMonth ? eur(r.perMonth) : "-"}</td>
      <td class="num">${r.paid ? eur(r.paid) : "-"}${r.date ? html`<br><small>${date(r.date)}</small>` : ""}</td>
      <td class="num">${r.diff ? (r.diff > 0 ? "+" : "") + eur(r.diff) : "-"}</td>
      <td><span class=${`chip ${CHIP[r.status] ?? ""}`}>${t(`ex.states.${r.status}`)}</span></td>
      <td>${r.fromDocument ? html`<span data-no-translate>${r.docTitle}</span>` : t("ex.byHand")}</td>
      <td><div class="cluster">
        <button type="button" class="icon-btn" aria-label=${t("ex.edit")} title=${t("ex.edit")} @click=${() => open(go, { id: r.id, kind: r.kind, payee: r.payee, amount: asText(r.cents), cadence: r.cadence, from: r.from, to: r.to, k: r.k })}>✎</button>
        <button type="button" class="icon-btn" aria-label=${t("ex.delete")} title=${t("ex.delete")} @click=${() => remove(go, r)}>✕</button></div></td>
    </tr>`)}</tbody>
    <tfoot><tr><td colspan="3">${t("total")}</td><td class="num">${eur(month)}</td><td colspan="5"></td></tr></tfoot></table></div>`;
}

function suggestions(go) {
  if (!ui.found) return "";
  if (!ui.found.length) return html`<p class="empty" role="status">${t("ex.noneFound")}</p>`;
  return html`<h3>${t("ex.foundTitle", { n: ui.found.length })}</h3><p class="hint">${t("ex.foundHint")}</p>
    <div class="table-wrap"><table class="ui-table"><tbody>${ui.found.map((s) => html`<tr>
      <td>${t(`ex.kinds.${s.kind}`)}</td><td data-no-translate>${s.payee}</td>
      <td class="num">${eur(s.cents)} <small>${t(`ex.cadences.${s.cadence}`)}</small></td>
      <td>${s.from ? date(s.from) : ""}</td><td data-no-translate>${s.title}</td>
      <td><div class="cluster">
        <button type="button" class="btn btn--sm" @click=${() => open(go, { key: s.key, kind: s.kind, payee: s.payee, amount: asText(s.cents), cadence: s.cadence, from: s.from, k: s.k })}>${t("ex.check")}</button>
        <button type="button" class="btn btn--ghost btn--sm" @click=${() => dismiss(go, s.key)}>${t("ex.dismiss")}</button></div></td>
    </tr>`)}</tbody></table></div>`;
}

export function view(d, go) {
  mine();
  const body = html`<div class="ui-stack">
    <div class="cluster">
      <button type="button" class="btn" @click=${() => open(go, {})}>${t("ex.add")}</button>
      <button type="button" class="btn" @click=${() => look(go)}>${t("ex.look")}</button>
    </div>
    ${ui.form ? form(d, go) : ""}
    ${suggestions(go)}
    ${table(d, go)}
    ${d.missing.length ? html`<div><p class="hint">${t("ex.missing")}</p><div class="cluster">${d.missing.map((m) => html`<button type="button" class="chip chip--pill" title=${t("ex.add")} @click=${() => open(go, { payee: m.merchant, k: m.k, kind: m.category === "insurance" ? "insurance" : m.category === "utilities" ? "energy" : m.category === "taxes" ? "levy" : "rent" })}><span data-no-translate>${m.merchant}</span> · ${eur(m.perMonth)} +</button>`)}</div></div>` : ""}
  </div>`;
  return tileView(t("ex.title"), body, { sub: t("ex.sub"), cls: "ui-head-tone ui-tone--2" });
}
