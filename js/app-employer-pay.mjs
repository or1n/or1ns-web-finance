// Pay from your employer: which of it is salary, and the expenses the other payments repay. Suggestions, own search, link and undo.
import { toast } from "/shared/js/feedback.mjs";
import { matchList } from "/shared/js/match-list.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html, live } from "/shared/js/view.mjs";
import { about, money, send, what } from "./app-payback-ui.mjs";
import { call, date, eur, state } from "./ctx.mjs";
import { t } from "./i18n.mjs";

const STATUSES = ["open", "linked", "real", "salary", "all"];
let status = "open", query = "";
// the payment whose expenses are being searched, what was found and what is ticked
let finder = null;

export function reset() { finder = null; }
export const load = () => call("/api/employer-pay/list", { status, q: query, page: state.page, size: 10 });

const field = (label, control) => html`<label class="field"><span class="field__label">${label}</span>${control}</label>`;
const mark = (go, id, value) => send(go, "/api/employer-pay/mark", { id, state: value });
const link = (go, inId, outIds, confidence) => send(go, "/api/employer-pay/link", { inId, outIds, confidence }, (out) => (out.skipped ? t("df.skipped", { n: out.skipped }) : t("saved"))).then((ok) => { if (ok) finder = null; });

async function find(go, f) {
  try { f.found = await call("/api/employer-pay/search", { q: f.q, from: f.from, to: f.to }); }
  catch (e) { toast(e.message, { tone: "bad" }); }
  if (finder === f) go.draw();
}
function openFinder(go, id) {
  finder = finder?.id === id ? null : { id, q: "", from: "", to: "", found: null, ticked: new Map() };
  go.draw();
  if (finder) find(go, finder);
}

function searchPanel(p, go) {
  const f = finder, chosen = [...f.ticked.values()].reduce((s, c) => s + c, 0);
  const submit = (e) => { e.preventDefault(); const el = e.target.elements; Object.assign(f, { q: el.q.value, from: el.from.value, to: el.to.value }); find(go, f); };
  const tick = (row) => (e) => { if (e.target.checked) f.ticked.set(row.id, row.cents); else f.ticked.delete(row.id); go.draw(); };
  const rows = f.found?.items ?? [];
  return html`<div class="ui-stack">
    <form class="filters cluster cluster--end" @submit=${submit}>
      ${field(t("search"), html`<input class="input" type="search" name="q" maxlength="60" placeholder=${t("df.searchHint")} .value=${live(f.q)}>`)}
      ${field(t("from"), html`<input class="input" type="date" name="from" .value=${live(f.from)}>`)}
      ${field(t("to"), html`<input class="input" type="date" name="to" .value=${live(f.to)}>`)}
      <button class="btn btn--sm" type="submit">${t("search")}</button></form>
    ${!f.found ? html`<p class="small muted" role="status">${t("loading")}</p>` : !rows.length ? html`<p class="empty">${t("df.noExpense")}</p>` : html`
      ${f.found.total > rows.length ? html`<p class="small muted">${t("df.more", { n: f.found.total, shown: rows.length })}</p>` : ""}
      <div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("df.choose")}</th><th>${t("date")}</th><th>${t("merchant")}</th><th>${t("category")}</th><th class="num">${t("amount")}</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr><td><input type="checkbox" aria-label=${what(r)} .checked=${live(f.ticked.has(r.id))} @change=${tick(r)}></td>
        <td>${date(r.date)}</td><td data-no-translate>${r.merchant}</td><td class="small muted" data-no-translate>${about(r)}</td><td class="num">${eur(r.cents)}</td></tr>`)}</tbody></table></div>`}
    <div class="cluster"><span>${t("df.chosen", { chosen: eur(chosen), open: eur(p.open) })}</span>
      <button class="btn btn--primary btn--sm" type="button" ?disabled=${!f.ticked.size} @click=${() => link(go, p.id, [...f.ticked.keys()])}>${t("df.linkChosen")}</button></div>
  </div>`;
}

const links = (p, go) => (p.links.length ? html`<div class="table-wrap"><table class="sort-table"><tbody>${p.links.map((l) => html`<tr>
  <td>${date(l.date)}</td><td data-no-translate>${l.merchant}</td><td class="small muted" data-no-translate>${l.description}</td><td class="num">${eur(l.cents)}</td>
  <td><button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, "/api/paybacks/unlink", { inId: p.id, outId: l.id })}>${t("pb.unlink")}</button></td></tr>`)}</tbody></table></div>` : "");

function options(p, go) {
  if (!p.options.length) return html`<p class="small muted">${t("df.noOption")}</p>`;
  return matchList({
    items: [{ title: t("df.suggested"), sub: "", value: t("df.open", { amount: eur(p.open) }),
      options: p.options.map((o) => ({ ids: o.parts.map((x) => x.id), score: o.score, title: o.parts.map(what).join(" + "), sub: o.parts.map((x) => `${eur(x.cents)} ${x.description}`).join(" + "), value: eur(o.parts.reduce((s, x) => s + x.cents, 0)), reasons: o.reasons.map((r) => t(`df.reason.${r}`)) })) }],
    labels: { accept: t("pb.link"), reject: t("pb.notThis"), sure: (n) => t("pb.sure", { n }) },
    onAccept: (_i, o) => link(go, p.id, o.ids, o.score),
    // for a set, saying no to one of its expenses is enough to drop the set
    onReject: (_i, o) => send(go, "/api/paybacks/reject", { inId: p.id, outId: o.ids[0] }),
  });
}

function payment(p, go) {
  const button = (label, value) => html`<button class="btn btn--ghost btn--sm" type="button" @click=${() => mark(go, p.id, value)}>${label}</button>`;
  return html`<section class="ui-card ui-card--pad ui-stack" aria-label=${what(p)}>
    <div class="split"><div><strong data-no-translate>${what(p)}</strong> <span class="badge badge--muted">${t(`df.status.${p.status}`)}</span><div class="small muted" data-no-translate>${p.description}</div></div>
      <span class="ui-amount--in">+${money(p)}</span></div>
    ${links(p, go)}
    ${p.status === "open" ? options(p, go) : ""}
    <div class="cluster">
      ${p.open > 0 ? html`<button class="btn btn--sm" type="button" aria-expanded=${String(finder?.id === p.id)} @click=${() => openFinder(go, p.id)}>${finder?.id === p.id ? t("df.close") : t("df.findExpense")}</button>` : ""}
      ${p.status === "open" ? html`${button(t("df.realIncome"), "real")}${button(t("df.isSalary"), "salary")}` : ""}
      ${p.status === "real" ? button(t("df.undo"), "") : ""}
      ${p.status === "salary" ? button(t("df.notSalary"), "irregular") : ""}
    </div>
    ${finder?.id === p.id && p.open > 0 ? searchPanel(p, go) : ""}
  </section>`;
}

export function view(d, go) {
  const name = d.employer || t("employerWord");
  const show = (value) => { status = value; state.page = 0; finder = null; go.refresh(); };
  const turn = (step) => { state.page = d.page + step; finder = null; go.refresh(); };
  const pages = Math.max(Math.ceil(d.total / d.size), 1);
  const count = (id) => (id === "all" ? d.all : d.counts[id].n);
  return html`${tileView(t("df.title", { name }), html`
      <div class="seg" role="group" aria-label=${t("df.title", { name })}>${STATUSES.map((id) => html`<button type="button" class="seg__btn" aria-pressed=${String(status === id)} @click=${() => show(id)}>${t(`df.status.${id}`)} (${count(id)})</button>`)}</div>
      <form class="filters cluster cluster--end" @submit=${(e) => { e.preventDefault(); query = e.target.elements.q.value; show(status); }}>
        ${field(t("df.findPayment"), html`<input class="input" type="search" name="q" maxlength="60" .value=${live(query)}>`)}
        <button class="btn btn--sm" type="submit">${t("search")}</button>
        <button class="btn btn--primary btn--sm" type="button" ?disabled=${!d.counts.open.n} @click=${() => send(go, "/api/employer-pay/auto", {}, (out) => (out.linked ? t("df.linkedN", { n: out.linked }) : t("df.noneSure")))}>${t("df.linkSure")}</button></form>`, { sub: t("df.sub"), cls: "ui-head-tone ui-tone--2" })}
    ${d.items.length ? d.items.map((p) => payment(p, go)) : html`<p class="empty">${d.all ? t("df.none") : t("df.noEmployer", { name })}</p>`}
    ${pages > 1 ? html`<div class="cluster">
      <button class="btn btn--sm" type="button" ?disabled=${d.page <= 0} @click=${() => turn(-1)}>${t("previous")}</button>
      <span class="small muted">${t("pageOf", { page: d.page + 1, pages })}</span>
      <button class="btn btn--sm" type="button" ?disabled=${d.page + 1 >= pages} @click=${() => turn(1)}>${t("next")}</button></div>` : ""}`;
}
