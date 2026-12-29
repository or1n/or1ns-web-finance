// The import tab: choose a file, preview (column check, duplicates, codes), import; history, accounts and remembered merchants.

import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html } from "/shared/js/view.mjs";
import { call, catName, codeName, date, eur, state } from "./ctx.mjs";
import { locale, t } from "./i18n.mjs";

const MAX_FILE = 16 * 1024 * 1024;
let pending = null;   // { file: base64, preview }
let working = "";

export function reset() { pending = null; working = ""; }

function base64(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const say = (error) => toast(error.code ? t(`errors.${error.code}`) : error.message, { tone: "bad" });

async function read(file, go) {
  if (!file) return;
  if (file.size > MAX_FILE) { toast(t("tooBig"), { tone: "warn" }); return; }
  pending = null;
  try {
    working = t("reading"); go.draw();
    const data = base64(await file.arrayBuffer());
    working = t("checking", { name: file.name }); go.draw();
    pending = { file: data, preview: await call("/api/import/preview", { file: data }) };
  } catch (e) { say(e); }
  working = ""; go.draw();
}

async function commit(go) {
  working = t("importing"); go.draw();
  try {
    const out = await call("/api/import/commit", { file: pending.file });
    pending = null;
    toast(t("imported", { added: out.added, skipped: out.skipped }), { tone: "good" });
  } catch (e) { say(e); }
  working = ""; go.refresh();
}

function previewView(p, go) {
  const bad = p.errors.map((e) => e.line).join(", ") + (p.errorCount > p.errors.length ? ` … (${p.errorCount})` : "");
  return html`<h3>${t("preview")}</h3>
    <p>${t("previewSummary", { total: p.total, from: date(p.from), to: date(p.to), fresh: p.fresh, duplicates: p.duplicates, conflicts: p.conflicts, encoding: p.encoding })}</p>
    ${p.conflicts ? html`<p class="chip chip--warn">${t("conflictNote")}</p>` : ""}
    ${bad ? html`<p class="chip chip--warn">${t("badRows", { lines: bad })}</p>` : ""}
    <div class="cluster"><button class="btn btn--primary" type="button" ?disabled=${!p.fresh || !!working} @click=${() => commit(go)}>${p.fresh ? t("doImport", { n: p.fresh }) : t("nothingNew")}</button>
      <button class="btn btn--ghost" type="button" @click=${() => { pending = null; go.draw(); }}>${t("cancel")}</button></div>
    <h3>${t("accounts")}</h3><ul>${p.accounts.map((a) => html`<li data-no-translate>${a.iban} (${a.currency}): ${a.rows}</li>`)}</ul>
    <h3>${t("codesInFile")}</h3>
    <div class="table-wrap"><table class="sort-table"><tbody>${Object.entries(p.codes).sort((a, b) => b[1] - a[1]).map(([c, n]) => html`<tr><td>${c || "-"}</td><td>${codeName(c)}</td><td class="num">${n}</td></tr>`)}</tbody></table></div>
    <h3>${t("firstRows")}</h3>
    <div class="table-wrap"><table class="sort-table"><tbody>${p.sample.map((r) => html`<tr><td>${date(r.date)}</td><td data-no-translate>${r.name}</td><td class="small muted" data-no-translate>${r.description}</td><td class="num">${eur(r.amount, r.currency)}</td></tr>`)}</tbody></table></div>
    <details><summary>${t("mapping")}</summary>
      <div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("field")}</th><th>${t("column")}</th></tr></thead><tbody>${p.mapping.map((m) => html`<tr><td data-no-translate>${m.field}</td><td data-no-translate>${m.header ?? t("missingColumn")}</td></tr>`)}</tbody></table></div>
      ${p.unknownHeaders.length ? html`<p class="small muted">${t("extraColumns", { list: p.unknownHeaders.join(", ") })}</p>` : ""}
    </details>`;
}

async function undo(entry, go) {
  if (!(await ask({ title: t("undoTitle"), text: t("undoText", { n: entry.added }), ok: t("remove"), cancel: t("cancel"), tone: "danger" }))) return;
  try { const out = await call("/api/import/undo", { id: entry.id }); toast(t("removed", { n: out.removed })); } catch (e) { say(e); }
  go.refresh();
}

export function view(go) {
  const { accounts, imports, memory } = state.meta;
  const drop = (e) => { e.preventDefault(); read(e.dataTransfer.files[0], go); };
  const rename = async (e, iban) => {
    e.preventDefault();
    try { await call("/api/account", { iban, name: e.currentTarget.alias.value }); toast(t("saved"), { tone: "good" }); go.refresh(); } catch (err) { say(err); }
  };
  const chooser = html`<div class="ui-stack" @dragover=${(e) => e.preventDefault()} @drop=${drop}>
    ${state.profile === state.demo ? html`<p>${t("errors.demo")}</p>` : ""}
    <label class="field"><span class="field__label">${t("chooseFile")}</span><input type="file" accept=".csv,text/csv" ?disabled=${!!working} @change=${(e) => { read(e.target.files[0], go); e.target.value = ""; }}></label>
    <p class="small muted">${t("dropHint")}</p>
    ${working ? html`<div role="status"><p>${working}</p><div class="meter meter--indeterminate"><div class="meter__fill"></div></div></div>` : ""}
    ${pending ? previewView(pending.preview, go) : ""}
  </div>`;
  const when = (iso) => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return html`${tileView(t("importTitle"), chooser, { sub: t("importSub") })}
    ${accounts.length ? tileView(t("accounts"), html`<div class="table-wrap"><table class="sort-table">
      <thead><tr><th>${t("account")}</th><th class="num">${t("rows")}</th><th>${t("period")}</th><th class="num">${t("balance")}</th><th>${t("accountName")}</th></tr></thead>
      <tbody>${accounts.map((a) => html`<tr><td data-no-translate>${a.iban}</td><td class="num">${a.rows}</td><td>${date(a.first)} - ${date(a.last)}</td><td class="num">${a.balance == null ? "" : eur(a.balance, a.currency)}</td>
        <td><form class="cluster" @submit=${(e) => rename(e, a.iban)}><label class="field"><input type="text" name="alias" maxlength="40" aria-label=${t("accountName")} .value=${a.name}></label><button class="btn btn--sm" type="submit">${t("save")}</button></form></td></tr>`)}</tbody></table></div>`, { sub: "" }) : ""}
    ${imports.length ? tileView(t("importHistory"), html`<div class="table-wrap"><table class="sort-table">
      <thead><tr><th>${t("when")}</th><th class="num">${t("added")}</th><th class="num">${t("skipped")}</th><th></th></tr></thead>
      <tbody>${imports.map((i) => html`<tr><td>${when(i.at)}</td><td class="num">${i.added}</td><td class="num">${i.skipped}</td><td><button class="btn btn--sm btn--ghost" type="button" @click=${() => undo(i, go)}>${t("undo")}</button></td></tr>`)}</tbody></table></div>`, { sub: "" }) : ""}
    ${tileView(t("memory"), memory.length ? html`<div class="table-wrap"><table class="sort-table"><tbody>${memory.map((m) => html`<tr><td data-no-translate>${m.merchant}</td><td>${catName(m.category)}</td>
        <td><button class="btn btn--sm btn--ghost" type="button" @click=${() => call("/api/forget", { mkey: m.mkey }).then(go.refresh, say)}>${t("forget")}</button></td></tr>`)}</tbody></table></div>` : html`<p class="empty">${t("memoryNone")}</p>`, { sub: "" })}`;
}
