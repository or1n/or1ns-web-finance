// The letters tab: government letters saved from the MijnOverheid Berichtenbox. Import (preview first), then what each
// letter asks, by when, and whether the bank export shows it as paid.

import { toast } from "/shared/js/feedback.mjs";
import { centsText, parseCents } from "/shared/js/money.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html, live, repeat } from "/shared/js/view.mjs";
import { call, date, eur, state } from "./ctx.mjs";
import { t } from "./i18n.mjs";

const SHOWS = ["open", "amounts", "all"];
const KINDS = ["pay", "receive", "info"];
let pending = null;   // what an import would do
let working = "", editing = null, show = "amounts", page = 0;
const PER_PAGE = 25;
const changes = new Map();   // message id to what was typed over in the preview
let previewShow = "amounts", previewPage = 0;
const forget = () => { pending = null; changes.clear(); previewPage = 0; };

export function reset() { forget(); working = ""; editing = null; page = 0; }
export const load = () => call("/api/letters/list", { page, show });
const say = (e) => toast(e.code ? t(`errors.${e.code}`) : e.message, { tone: "bad" });

async function check(go) {
  working = t("lt.checking"); forget(); go.draw();
  try { pending = await call("/api/letters/preview"); } catch (e) { say(e); }
  working = ""; go.draw();
}

async function commit(go) {
  const edits = [];
  for (const i of pending.items) {
    const typed = changes.get(i.messageId);
    if (!typed) continue;
    const e = { ...fieldsOf(i), ...typed };
    const cents = e.amount.trim() ? parseCents(e.amount) : 0, reference = e.reference.replace(/[ .]/g, "");
    if (cents === undefined || !/^(\d{8,35})?$/.test(reference)) { toast(t("lt.badRow", { date: date(i.date) }), { tone: "warn" }); return; }
    edits.push({ messageId: i.messageId, kind: e.kind, cents, due: e.due, reference });
  }
  working = t("importing"); go.draw();
  try {
    const out = await call("/api/letters/commit", { edits });
    forget();
    toast(t("lt.imported", out), { tone: "good" });
  } catch (e) { say(e); }
  working = ""; go.refresh();
}

async function change(go, body) {
  try { await call("/api/letters/update", body); editing = null; toast(t("saved"), { tone: "good" }); go.refresh(); } catch (e) { say(e); }
}

async function openPdf(id, index) {
  try {
    const file = await call("/api/letters/pdf", { id, index });
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0))], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { say(e); }
}

function save(e, letter, go) {
  e.preventDefault();
  const el = e.target.elements;
  const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(el.amount.value.trim());
  if (!m) { toast(t("errors.badValue"), { tone: "warn" }); return; }
  change(go, { id: letter.id, kind: el.kind.value, cents: Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")), due: el.due.value });
}

const fieldsOf = (i) => ({ kind: i.kind, amount: i.cents ? centsText(i.cents) : "", due: i.due, reference: i.reference });

function previewRow(i) {
  const v = { ...fieldsOf(i), ...changes.get(i.messageId) };
  const set = (field) => (e) => changes.set(i.messageId, { ...changes.get(i.messageId), [field]: e.target.value });
  const label = (name) => `${name}, ${date(i.date)}`;
  return html`<tr><td>${date(i.date)}</td><td data-no-translate>${i.sender}</td><td data-no-translate>${i.subject}</td>
    <td><select class="cell-input" aria-label=${label(t("kind"))} .value=${live(v.kind)} @change=${set("kind")}>${KINDS.map((k) => html`<option value=${k} ?selected=${k === v.kind}>${t(`lt.kind.${k}`)}</option>`)}</select></td>
    <td class="num"><input class="cell-input input--num" inputmode="decimal" maxlength="16" aria-label=${label(t("amount"))} .value=${live(v.amount)} @input=${set("amount")}></td>
    <td><input class="cell-input" type="date" aria-label=${label(t("lt.due"))} .value=${live(v.due)} @input=${set("due")}></td>
    <td><input class="cell-input" inputmode="numeric" maxlength="45" aria-label=${label(t("lt.reference"))} data-no-translate .value=${live(v.reference)} @input=${set("reference")}></td></tr>`;
}

function previewView(p, go) {
  const wanted = previewShow === "all" ? p.items : p.items.filter((i) => i.cents);
  const pages = Math.max(1, Math.ceil(wanted.length / PER_PAGE)), at = Math.min(previewPage, pages - 1);
  const turn = (to) => { previewPage = to; go.draw(); };
  return html`<h3>${t("preview")}</h3><p>${t("lt.found", { fresh: p.fresh, amounts: p.withAmount, refs: p.withReference, duplicates: p.duplicates })}</p>
    ${p.items.length ? html`<p class="small muted">${t("lt.editHint")}</p>
      <div class="seg">${["amounts", "all"].map((s) => html`<button type="button" class="seg__btn" aria-pressed=${String(previewShow === s)} @click=${() => { previewShow = s; turn(0); }}>${t(`lt.show.${s}`)}</button>`)}</div>
      <div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("date")}</th><th>${t("lt.sender")}</th><th>${t("lt.subject")}</th><th>${t("kind")}</th><th class="num">${t("amount")}</th><th>${t("lt.due")}</th><th>${t("lt.reference")}</th></tr></thead>
      <tbody>${repeat(wanted.slice(at * PER_PAGE, (at + 1) * PER_PAGE), (i) => i.messageId, previewRow)}</tbody></table></div>
      <div class="cluster"><button class="btn btn--sm" type="button" ?disabled=${at <= 0} @click=${() => turn(at - 1)}>${t("previous")}</button>
        <span class="small muted">${t("pageOf", { page: at + 1, pages })}</span>
        <button class="btn btn--sm" type="button" ?disabled=${at >= pages - 1} @click=${() => turn(at + 1)}>${t("next")}</button></div>` : ""}
    <div class="cluster"><button class="btn btn--primary" type="button" ?disabled=${!p.fresh || !!working} @click=${() => commit(go)}>${p.fresh ? t("lt.doImport", { n: p.fresh }) : t("nothingNew")}</button>
      <button class="btn btn--ghost" type="button" @click=${() => { forget(); go.draw(); }}>${t("cancel")}</button></div>`;
}

function editor(l, go) {
  return html`<form class="ui-stack" @submit=${(e) => save(e, l, go)}>
    <div class="ui-fieldgrid">
      <label class="field"><span class="field__label">${t("kind")}</span><select class="select" name="kind">${KINDS.map((k) => html`<option value=${k} ?selected=${k === l.kind}>${t(`lt.kind.${k}`)}</option>`)}</select></label>
      <label class="field"><span class="field__label">${t("amount")}</span><input class="input" type="text" inputmode="decimal" name="amount" .value=${live((l.cents / 100).toFixed(2))}></label>
      <label class="field"><span class="field__label">${t("lt.due")}</span><input class="input" type="date" name="due" .value=${live(l.due)}></label></div>
    <div class="cluster"><button class="btn btn--primary btn--sm" type="submit">${t("save")}</button></div>
  </form>`;
}

function row(l, go) {
  const warn = l.status === "open" || l.status === "partly";
  return html`<tr><td>${date(l.date)}</td><td data-no-translate>${l.sender}</td>
    <td><span data-no-translate>${l.subject}</span>
      ${l.files.map((name, i) => html`<div><button class="btn btn--ghost btn--sm" type="button" title=${name} @click=${() => openPdf(l.id, i)}>${t("lt.pdf")}</button></div>`)}
      ${editing === l.id ? editor(l, go) : ""}</td>
    <td>${t(`lt.kind.${l.kind}`)}</td><td class="num">${l.cents ? eur(l.cents) : ""}</td><td>${l.due ? date(l.due) : ""}</td>
    <td><span class=${warn ? "chip chip--warn" : "badge badge--muted"}>${t(`lt.st.${l.status}`)}</span>${l.overdue ? html` <span class="chip chip--warn">${t("lt.overdue")}</span>` : ""}
      ${l.txs.map((x) => html`<div class="small muted">${date(x.date)} ${eur(x.amount)} <span data-no-translate>${x.name}</span></div>`)}</td>
    <td><div class="cluster">
      <button class="btn btn--ghost btn--sm" type="button" aria-expanded=${String(editing === l.id)} @click=${() => { editing = editing === l.id ? null : l.id; go.draw(); }}>${editing === l.id ? t("close") : t("lt.correct")}</button>
      ${l.handled ? html`<button class="btn btn--ghost btn--sm" type="button" @click=${() => change(go, { id: l.id, handled: "" })}>${t("lt.undo")}</button>`
        : html`<button class="btn btn--ghost btn--sm" type="button" @click=${() => change(go, { id: l.id, handled: "paid" })}>${t("lt.markPaid")}</button>
          <button class="btn btn--ghost btn--sm" type="button" @click=${() => change(go, { id: l.id, handled: "ignored" })}>${t("lt.ignore")}</button>`}
    </div></td></tr>`;
}

export function view(d, go) {
  const demo = state.profile === state.demo;
  const top = html`<div class="ui-stack">
    ${demo ? html`<p>${t("errors.demo")}</p>` : ""}
    <div class="cluster"><button class="btn btn--primary" type="button" ?disabled=${demo || !!working} @click=${() => check(go)}>${t("lt.importButton")}</button></div>
    ${working ? html`<div role="status"><p>${working}</p><div class="meter meter--indeterminate"><div class="meter__fill"></div></div></div>` : ""}
    ${pending ? previewView(pending, go) : ""}
  </div>`;
  const turn = (to) => { page = to; go.refresh(); };
  const table = html`<div class="ui-stack">
    <p>${t("lt.summary", { count: d.openCount, amount: eur(d.openCents) })}</p><p class="small muted">${t("lt.guess")}</p>
    <div class="seg">${SHOWS.map((s) => html`<button type="button" class="seg__btn" aria-pressed=${String(show === s)} @click=${() => { show = s; turn(0); }}>${t(`lt.show.${s}`)}</button>`)}</div>
    ${d.items.length ? html`<div class="table-wrap"><table class="sort-table">
      <thead><tr><th>${t("date")}</th><th>${t("lt.sender")}</th><th>${t("lt.subject")}</th><th>${t("kind")}</th><th class="num">${t("amount")}</th><th>${t("lt.due")}</th><th>${t("lt.status")}</th><th>${t("lt.action")}</th></tr></thead>
      <tbody>${d.items.map((l) => row(l, go))}</tbody></table></div>
      <div class="cluster"><button class="btn btn--sm" type="button" ?disabled=${d.page <= 0} @click=${() => turn(d.page - 1)}>${t("previous")}</button>
        <span class="small muted">${t("pageOf", { page: d.page + 1, pages: d.pages })}</span>
        <button class="btn btn--sm" type="button" ?disabled=${d.page >= d.pages - 1} @click=${() => turn(d.page + 1)}>${t("next")}</button></div>` : html`<p class="empty">${t("lt.none")}</p>`}
  </div>`;
  return html`${tileView(t("lt.title"), top, { sub: t("lt.sub") })}${tileView(t("lt.listTitle"), table, { sub: t("lt.listSub") })}`;
}
