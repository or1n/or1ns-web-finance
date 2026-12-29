// The payslips tab: import from the inbox folder or chosen PDFs (preview first), stored payslips with correction by hand,
// and the totals per year and employer for the income tax return.

import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html, live } from "/shared/js/view.mjs";
import { call, date, eur, state } from "./ctx.mjs";
import { locale, t } from "./i18n.mjs";

const FIELDS = ["gross", "taxable", "taxWithheld", "net", "ikb", "holidayPay", "pension", "reimbursed", "travel"];
const TYPES = ["income", "reimbursement", "deduction", "tax", "info"];
const MAX_TOTAL = 16 * 1024 * 1024;
let pending = null;   // { files?: [{ name, data }], items }
let working = "", editing = null;

export function reset() { pending = null; working = ""; editing = null; }
export const load = () => call("/api/payslips/list");

const month = (ym) => new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z"));
const say = (e) => toast(e.code ? t(`errors.${e.code}`) : e.message, { tone: "bad" });

function base64(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Without files the server reads the inbox folder and the folders of saved documents. */
async function check(chosen, go) {
  pending = null;
  try {
    let files;
    if (chosen) {
      if (!chosen.length) return;
      if (chosen.reduce((s, f) => s + f.size, 0) > MAX_TOTAL) { toast(t("ps.tooBig"), { tone: "warn" }); return; }
      files = [];
      for (const [i, f] of chosen.entries()) {
        working = t("ps.reading", { n: i + 1, total: chosen.length }); go.draw();
        files.push({ name: f.name, data: base64(await f.arrayBuffer()) });
      }
    }
    working = t("ps.checking"); go.draw();
    pending = { files, ... (await call("/api/payslips/preview", { files })) };
  } catch (e) { say(e); }
  working = ""; go.draw();
}

async function commit(go) {
  working = t("importing"); go.draw();
  try {
    const out = await call("/api/payslips/commit", { files: pending.files });
    pending = null;
    toast(t("ps.imported", out), { tone: out.failed ? "warn" : "good" });
  } catch (e) { say(e); }
  working = ""; go.refresh();
}

function previewView({ items: all, other }, go) {
  const fresh = all.filter((i) => i.status === "new").length;
  const items = all.filter((i) => !i.annual), stated = all.filter((i) => i.annual);
  return html`<h3>${t("preview")}</h3>${other ? html`<p class="small muted">${t("ps.other", { n: other })}</p>` : ""}
    ${stated.length ? html`<div class="table-wrap"><table class="ui-table"><thead><tr><th>${t("ps.year")}</th><th>${t("ps.result")}</th><th class="num">${t("ps.printedTaxable")}</th><th class="num">${t("ps.printedTax")}</th></tr></thead>
      <tbody>${stated.map((i) => html`<tr><td>${i.annual.year}</td><td>${t(`ps.status.${i.status}`)}</td><td class="num">${eur(i.annual.wage)}</td><td class="num">${eur(i.annual.tax)}</td></tr>`)}</tbody></table></div>` : ""}
    ${!items.length ? html`<p class="empty">${t("ps.inboxEmpty")}</p>` : html`<div class="table-wrap"><table class="sort-table">
    <thead><tr><th>${t("ps.file")}</th><th>${t("ps.result")}</th><th>${t("ps.employer")}</th><th>${t("ps.month")}</th>${["gross", "taxable", "taxWithheld", "net", "travel"].map((f) => html`<th class="num">${t(`ps.f.${f}`)}</th>`)}</tr></thead>
    <tbody>${items.map((i) => html`<tr><td data-no-translate>${i.name}</td>
      <td>${i.status === "error" ? html`<span class="chip chip--warn">${t(`errors.${i.code}`)}</span>` : html`<span class="badge badge--muted">${t(`ps.status.${i.status}`)}</span>
        ${i.sameMonth ? html`<span class="chip chip--warn">${t("ps.sameMonth")}</span>` : ""}${i.slip.unmatched ? html`<span class="chip chip--warn">${t("ps.unmatched", { amount: eur(i.slip.unmatched) })}</span>` : ""}`}</td>
      <td data-no-translate>${i.slip?.employer ?? ""}</td><td>${i.slip ? month(i.slip.period) : ""}</td>
      ${["gross", "taxable", "taxWithheld", "net", "travel"].map((f) => html`<td class="num">${i.slip ? eur(i.slip[f]) : ""}</td>`)}</tr>`)}</tbody></table></div>`}
    <div class="cluster"><button class="btn btn--primary" type="button" ?disabled=${!fresh || !!working} @click=${() => commit(go)}>${fresh ? t("ps.doImport", { n: fresh }) : t("nothingNew")}</button>
      <button class="btn btn--ghost" type="button" @click=${() => { pending = null; go.draw(); }}>${t("cancel")}</button></div>`;
}

/** "-12,50" to cents; undefined when not an amount. */
export function signedCents(text) {
  const m = /^(-?)(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(String(text).trim());
  return m ? (m[1] ? -1 : 1) * (Number(m[2]) * 100 + Number((m[3] || "").padEnd(2, "0"))) : undefined;
}

async function save(e, slip, go) {
  e.preventDefault();
  const el = e.target.elements, fields = { period: el.period.value };
  for (const f of FIELDS) {
    const value = signedCents(el[f].value);
    if (value === undefined) { toast(t("errors.badValue"), { tone: "warn" }); return; }
    if (value !== slip[f]) fields[f] = value;
  }
  const types = slip.lines.map((_l, i) => el[`type${i}`].value);
  try { await call("/api/payslips/update", { id: slip.id, fields, types }); editing = null; toast(t("saved"), { tone: "good" }); go.refresh(); } catch (err) { say(err); }
}

async function remove(slip, go) {
  if (!(await ask({ title: t("ps.deleteTitle"), text: t("ps.deleteText"), ok: t("remove"), cancel: t("cancel"), tone: "danger" }))) return;
  try { await call("/api/payslips/delete", { id: slip.id }); editing = null; } catch (e) { say(e); }
  go.refresh();
}

function editor(s, go) {
  return html`<form class="ui-stack" @submit=${(e) => save(e, s, go)}>
    <div class="ui-fieldgrid"><label class="field"><span class="field__label">${t("ps.month")}</span><input class="input" type="month" name="period" required .value=${live(s.period)}></label>
      ${FIELDS.map((f) => html`<label class="field"><span class="field__label">${t(`ps.f.${f}`)}</span><input class="input" type="text" inputmode="decimal" name=${f} .value=${live((s[f] / 100).toFixed(2))}></label>`)}</div>
    <div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("description")}</th><th class="num">${t("amount")}</th><th>${t("kind")}</th></tr></thead>
      <tbody>${s.lines.map((l, i) => html`<tr><td data-no-translate>${l.name}</td><td class="num">${eur(l.cents)}</td>
        <td><select class="select" name=${`type${i}`} aria-label=${`${t("kind")}: ${l.name}`}>${TYPES.map((k) => html`<option value=${k} ?selected=${k === l.type}>${t(`ps.type.${k}`)}</option>`)}</select></td></tr>`)}</tbody></table></div>
    <div class="cluster"><button class="btn btn--primary btn--sm" type="submit">${t("save")}</button>
      <button class="btn btn--ghost btn--sm" type="button" @click=${() => remove(s, go)}>${t("remove")}</button></div>
  </form>`;
}

async function saveStatement(e, y, go) {
  const box = e.target.closest("tr").querySelectorAll("input");
  const [wage, tax] = [...box].map((i) => signedCents(i.value));
  if (wage === undefined || tax === undefined || wage < 0 || tax < 0) { toast(t("errors.badValue"), { tone: "warn" }); return; }
  try { await call("/api/payslips/annual", { id: y.statement, wage, tax }); toast(t("saved"), { tone: "good" }); go.refresh(); } catch (err) { say(err); }
}

/** A printed figure; from an annual statement it can be corrected in place. */
function printed(y, key, label, go) {
  if (y.statement) return html`<input class="cell-input input--num" inputmode="decimal" aria-label=${`${label} ${y.year}`} .value=${live((y[key] / 100).toFixed(2))} @change=${(e) => saveStatement(e, y, go)}>`;
  return y[key] === null ? "" : eur(y[key]);
}

async function addPayment(e, go) {
  e.preventDefault();
  const el = e.target.elements, figures = ["gross", "taxWithheld", "net"].map((f) => [f, signedCents(el[f].value)]);
  if (figures.some(([, v]) => v === undefined)) { toast(t("errors.badValue"), { tone: "warn" }); return; }
  try { await call("/api/payslips/add", { employer: el.employer.value, period: el.period.value, ...Object.fromEntries(figures) }); e.target.reset(); toast(t("saved"), { tone: "good" }); go.refresh(); } catch (err) { say(err); }
}

/** For a payment without a document, such as a yearly correction. */
function addForm(go) {
  return html`<details><summary>${t("ps.addByHand")}</summary><form class="ui-stack" @submit=${(e) => addPayment(e, go)}>
    <div class="ui-fieldgrid"><label class="field"><span class="field__label">${t("ps.employer")}</span><input class="input" type="text" name="employer" maxlength="80" list="hub-parties" required></label>
      <label class="field"><span class="field__label">${t("ps.month")}</span><input class="input" type="month" name="period" required></label>
      ${["gross", "taxWithheld", "net"].map((f) => html`<label class="field"><span class="field__label">${t(`ps.f.${f}`)}</span><input class="input" type="text" inputmode="decimal" name=${f} required></label>`)}</div>
    <div class="cluster"><button class="btn btn--primary btn--sm" type="submit">${t("save")}</button></div>
  </form></details>`;
}

function years(rows, go) {
  const cols = ["taxable", "taxWithheld", "gross", "net", "pension", "travel"];
  return html`<p class="small muted">${t("ps.yearsNote")}</p><div class="table-wrap"><table class="sort-table">
    <thead><tr><th>${t("ps.year")}</th><th>${t("ps.employer")}</th><th class="num">${t("ps.months")}</th>${cols.map((f) => html`<th class="num">${t(`ps.f.${f}`)}</th>`)}<th class="num">${t("ps.printedTaxable")}</th><th class="num">${t("ps.printedTax")}</th></tr></thead>
    <tbody>${rows.map((y) => html`<tr><td>${y.year}</td><td data-no-translate>${y.employer}</td><td class="num">${y.months}</td>${cols.map((f) => html`<td class="num">${eur(y[f])}</td>`)}
      ${y.noStatement ? html`<td class="num small muted" colspan="2">${t("ps.noStatement")}</td>` : html`<td class="num">${printed(y, "printedTaxable", t("ps.printedTaxable"), go)} ${y.printedTaxable !== null && y.printedTaxable !== y.taxable ? html`<span class="chip chip--warn">${t("ps.differs")}</span>` : ""}</td>
      <td class="num">${printed(y, "printedTax", t("ps.printedTax"), go)} ${y.printedTax !== null && y.printedTax !== y.taxWithheld ? html`<span class="chip chip--warn">${t("ps.differs")}</span>` : ""}</td>`}</tr>`)}</tbody></table></div>`;
}

export function view(d, go) {
  const demo = state.profile === state.demo;
  const chooser = html`<div class="ui-stack">
    ${demo ? html`<p>${t("errors.demo")}</p>` : ""}
    <div class="cluster"><button class="btn btn--primary" type="button" ?disabled=${demo || !!working} @click=${() => check(null, go)}>${t("ps.importButton")}</button></div>
    <p class="small muted">${t("ps.inboxHint")}</p>
    <label class="field"><span class="field__label">${t("ps.chooseFiles")}</span><input type="file" accept=".pdf,application/pdf" multiple ?disabled=${demo || !!working} @change=${(e) => { check([...e.target.files], go); e.target.value = ""; }}></label>
    ${working ? html`<div role="status"><p>${working}</p><div class="meter meter--indeterminate"><div class="meter__fill"></div></div></div>` : ""}
    ${pending ? previewView(pending, go) : ""}
    ${demo ? "" : addForm(go)}
  </div>`;
  return html`${tileView(t("ps.title"), chooser, { sub: t("ps.sub") })}
    ${d.years.length ? tileView(t("ps.yearsTitle"), years(d.years, go), { sub: t("ps.yearsSub") }) : ""}
    ${tileView(t("ps.listTitle"), d.items.length ? html`${d.items.map((s) => html`<div class="ui-stack">
      <div class="split"><div><strong>${month(s.period)}</strong> <span data-no-translate>${s.employer}</span>${s.bankDate ? html` <span class="badge badge--muted">${t("ps.inBank", { date: date(s.bankDate) })}</span>` : ""}${s.edited ? html` <span class="badge badge--muted">${t("ps.edited")}</span>` : ""}
        <div class="small muted">${["gross", "taxWithheld", "net", "travel"].map((f) => `${t(`ps.f.${f}`)} ${eur(s[f])}`).join(" · ")}</div></div>
        <button class="btn btn--sm btn--ghost" type="button" aria-expanded=${String(editing === s.id)} @click=${() => { editing = editing === s.id ? null : s.id; go.draw(); }}>${editing === s.id ? t("close") : t("ps.correct")}</button></div>
      ${editing === s.id ? editor(s, go) : ""}</div>`)}` : html`<p class="empty">${t("ps.none")}</p>`, { sub: t("ps.listSub") })}`;
}
