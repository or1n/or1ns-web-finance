// Money fronted for others: the list per person, and giving money received a person and a payment.

import { choiceFilter } from "/shared/js/choice-filter.mjs";
import { paidLine } from "/shared/js/match-list.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html } from "/shared/js/view.mjs";
import { money, send, what } from "./app-payback-ui.mjs";
import { call, date, eur, state } from "./ctx.mjs";
import { t } from "./i18n.mjs";

// this year first; the earlier years are there when the older record is being tidied
let older = false;
// the payment picked for each received amount, kept while the page redraws
const paid = new Map();
export const load = (view) => (view === "assign" ? call("/api/fronted/incoming", { page: state.page, size: 20, q: { older } }) : call("/api/fronted/people"));

const tile = (title, sub, body) => tileView(title, body, { sub, cls: "ui-head-tone ui-tone--5" });
const none = (text) => html`<p class="empty">${text}</p>`;

function record(x, go) {
  const hand = x.id ? html`<button class="btn btn--sm" type="button" @click=${() => send(go, "/api/fronted/repaid", { id: x.id, cents: x.byHand ? 0 : "" })}>${t(x.byHand ? "fr.undoHand" : "fr.byHand")}</button>` : "";
  return html`<tr><td>${date(x.date)}</td><td data-no-translate>${x.merchant}</td><td class="small muted" data-no-translate>${x.note}</td><td class="num">${eur(x.cents)}</td>
    <td><div class="cluster"><button class="btn btn--ghost btn--sm" type="button" @click=${() => go.openTx(x.txId)}>${t("pb.open")}</button>${x.linked >= x.cents ? "" : hand}</div></td></tr>`;
}

/** A note under a list that was cut short. */
const cut = (shown, total) => (total > shown ? html`<p class="small muted">${t("fr.showing", { shown, total })}</p>` : "");

const received = (p, go) => html`<div class="table-wrap"><table class="sort-table"><caption>${t("fr.received")}</caption><tbody>${p.received.map((x) => html`<tr><td>${date(x.date)}</td><td data-no-translate>${x.merchant}</td>
  <td class="small muted" data-no-translate>${x.description}</td><td class="num">${eur(x.cents)}</td>
  <td><button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, "/api/fronted/unassign", { inId: x.txId })}>${t("pb.unlink")}</button></td></tr>`)}</tbody></table></div>`;

export function peopleView(d, go) {
  const person = (p) => html`<div class="ui-stack">
    ${paidLine({ label: p.name, paid: Math.min(p.repaid, p.fronted), total: p.fronted, text: p.more ? t("fr.more", { amount: eur(p.more) }) : t("pb.ofPaid", { paid: eur(p.repaid), total: eur(p.fronted) }) })}
    <details><summary>${t("fr.open")} ${eur(p.open)}</summary>
      ${p.items.length ? html`<div class="table-wrap"><table class="sort-table"><tbody>${p.items.map((x) => record(x, go))}</tbody></table></div>` : ""}
      ${cut(p.items.length, p.itemsTotal)}
      ${p.received.length ? received(p, go) : ""}
      ${cut(p.received.length, p.receivedTotal)}
    </details></div>`;
  return tile(t("fr.title"), t("fr.sub"), d.people.length
    ? html`<p><strong>${t("fr.total", { fronted: eur(d.fronted), open: eur(d.open) })}</strong></p>${d.people.map(person)}${cut(d.people.length, d.peopleTotal)}`
    : none(t("fr.none")));
}

export function assignView(d, go) {
  const keyOf = (item) => `${state.profile}:${item.id}`;
  const picked = (item) => (item.options.some((o) => String(o.id) === paid.get(keyOf(item))) ? paid.get(keyOf(item)) : "0");
  const save = (item) => (e) => {
    e.preventDefault(); const f = e.target.elements;
    send(go, "/api/fronted/assign", { inId: item.id, person: f.person.value, outId: Number(picked(item)) });
  };
  const payment = (item) => choiceFilter({ label: t("fr.payment"), multi: false, chosen: [picked(item)],
    options: [{ value: "0", label: t("fr.noPayment") }, ...item.options.map((o) => ({ value: String(o.id), label: `${what(o)} · ${money(o)}` }))],
    onChange: ([id]) => { paid.set(keyOf(item), id ?? "0"); go.draw(); } });
  const row = (item) => html`<form class="ui-stack" @submit=${save(item)}>
    <div class="split"><span data-no-translate>${what(item)}</span><strong class="ui-amount--in">+${money(item)}</strong></div>
    <div class="small muted" data-no-translate>${item.description}</div>
    ${payment(item)}
    <div class="filters cluster cluster--end">
      <label class="field"><span class="field__label">${t("pb.person")}</span><input class="input" name="person" maxlength="60" list="fr-names" autocomplete="off" required .value=${item.person}></label>
      <button class="btn btn--primary btn--sm" type="submit">${t("fr.assign")}</button>
      <button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, "/api/paybacks/reject", { inId: item.id })}>${t("fr.skip")}</button></div></form>`;
  const pages = Math.max(Math.ceil(d.total / d.size), 1);
  const turn = (step) => { state.page += step; go.refresh(); };
  return tile(t("fr.assignTitle"), t("fr.assignSub"), html`<div class="split"><p>${t("fr.count", { n: d.total })}</p>
      <button class="btn btn--sm" type="button" aria-pressed=${String(d.older)} @click=${() => { older = !older; state.page = 0; go.reload(); }}>${d.older ? t("fr.thisYear") : t("fr.older")}</button></div>
    <datalist id="fr-names">${d.names.map((n) => html`<option value=${n}></option>`)}</datalist>
    ${d.items.length ? d.items.map(row) : none(t("fr.nothing"))}
    ${pages < 2 ? "" : html`<div class="cluster"><button class="btn btn--sm" type="button" ?disabled=${d.page <= 0} @click=${() => turn(-1)}>${t("previous")}</button>
      <span class="small muted">${t("pageOf", { page: d.page + 1, pages })}</span>
      <button class="btn btn--sm" type="button" ?disabled=${d.page + 1 >= pages} @click=${() => turn(1)}>${t("next")}</button></div>`}`);
}
