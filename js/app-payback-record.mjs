// The payback part of one transaction: what is linked, what can be, what is expected back, and the rules made from a payment.

import { choiceFilter } from "/shared/js/choice-filter.mjs";
import { matchList } from "/shared/js/match-list.mjs";
import { html, live } from "/shared/js/view.mjs";
import { about, money, send, what } from "./app-payback-ui.mjs";
import { date, eur, state } from "./ctx.mjs";
import { cents } from "./format.mjs";
import { locale, t } from "./i18n.mjs";

const euros = (c) => (c ? String(c / 100) : "");
const people = (form) => [...form.querySelectorAll("[data-person]")].map((row) => ({
  name: row.querySelector("[name=name]").value, cents: cents(row.querySelector("[name=amount]").value) ?? 0, match: row.querySelector("[name=match]").value,
}));
let rows = 2;

const field = (label, control) => html`<label class="field"><span class="field__label">${label}</span>${control}</label>`;

function shareForm(r, go) {
  const save = (e) => { e.preventDefault(); const f = e.target; send(go, "/api/paybacks/share", { share: { outId: r.id, name: f.elements.title.value, since: f.elements.since.value, people: people(f) } }); };
  return html`<details><summary>${t("pb.makeShared")}</summary><form class="ui-stack" @submit=${save}>
    <p class="small muted">${t("pb.sharedHow")}</p>
    <div class="ui-fieldgrid">${field(t("name"), html`<input class="input" name="title" maxlength="60" .value=${r.merchant || ""}>`)}${field(t("from"), html`<input class="input" type="date" name="since" .value=${r.date}>`)}</div>
    ${Array.from({ length: rows }, () => html`<div class="ui-fieldgrid" data-person>
      ${field(t("pb.person"), html`<input class="input" name="name" maxlength="40" autocomplete="off">`)}
      ${field(t("pb.share"), html`<input class="input" name="amount" inputmode="decimal" size="8">`)}
      ${field(t("pb.matchWords"), html`<input class="input" name="match" maxlength="80" placeholder=${t("pb.matchHint")}>`)}</div>`)}
    <div class="cluster"><button type="button" class="btn btn--ghost btn--sm" @click=${() => { rows = Math.min(rows + 1, 20); go.draw(); }}>${t("pb.addPerson")}</button>
      <button type="submit" class="btn btn--primary btn--sm">${t("save")}</button></div></form></details>`;
}

function frontedForm(r, go) {
  const save = (e) => {
    e.preventDefault(); const f = e.target.elements, amount = f.amount.value.trim();
    send(go, "/api/fronted/set", { id: r.id, person: f.person.value, cents: amount ? cents(amount) ?? -1 : "" });
  };
  return html`<details><summary>${t("fr.make")}</summary><form class="ui-stack" @submit=${save}>
    <p class="small muted">${t("fr.makeHow")}</p>
    <div class="ui-fieldgrid">${field(t("pb.person"), html`<input class="input" name="person" maxlength="60" autocomplete="off" required>`)}
      ${field(t("amount"), html`<input class="input" name="amount" inputmode="decimal" size="8" placeholder=${t("fr.all")}>`)}</div>
    <div><button type="submit" class="btn btn--primary btn--sm">${t("save")}</button></div></form></details>`;
}

function ruleForm(r, go) {
  const weekday = new Date(r.date + "T00:00:00Z").getUTCDay();
  const day = new Intl.DateTimeFormat(locale(), { weekday: "long", timeZone: "UTC" }).format(new Date(r.date + "T00:00:00Z"));
  const save = (e) => {
    e.preventDefault(); const f = e.target.elements;
    send(go, "/api/paybacks/rule", { rule: { outId: r.id, name: f.title.value, weekday: f.sameDay.checked ? weekday : -1, days: Number(f.days.value), maxCents: cents(f.max.value) ?? 0, words: f.words.value, auto: f.auto.checked } });
  };
  return html`<details><summary>${t("pb.makeGroup")}</summary><form class="ui-stack" @submit=${save}>
    <p class="small muted">${t("pb.groupHow")}</p>
    <div class="ui-fieldgrid">${field(t("name"), html`<input class="input" name="title" maxlength="60" .value=${r.merchant || ""}>`)}
      ${field(t("pb.days"), html`<input class="input" type="number" name="days" min="1" max="45" value="7">`)}
      ${field(t("pb.maxEach"), html`<input class="input" name="max" inputmode="decimal" size="8">`)}
      ${field(t("pb.words"), html`<input class="input" name="words" maxlength="120" placeholder=${t("pb.wordsHint")}>`)}</div>
    <label class="check"><input type="checkbox" name="sameDay" checked> ${t("pb.onlyDay", { day })}</label>
    <label class="check"><input type="checkbox" name="auto"> ${t("pb.autoLink")}</label>
    <div><button type="submit" class="btn btn--primary btn--sm">${t("save")}</button></div></form></details>`;
}

/** @param {any} r the transaction @param {any} p the answer of /api/paybacks/tx */
export function paybackPanel(r, p, go) {
  if (!p?.side) return "";
  const out = p.side === "out";
  const ids = (other) => (out ? { inId: other.id, outId: r.id } : { inId: r.id, outId: other.id });
  const linked = p.linked.length ? html`<div class="table-wrap"><table class="sort-table"><tbody>${p.linked.map((l) => html`<tr>
    <td>${date(l.date)}</td><td data-no-translate>${l.merchant}</td><td class="small muted" data-no-translate>${l.description}</td><td class="num">${eur(l.cents)}</td>
    <td><span class="badge badge--muted">${t(`pb.source.${l.source}`)}</span></td>
    <td><button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, "/api/paybacks/unlink", ids(l))}>${t("pb.unlink")}</button></td></tr>`)}</tbody></table></div>` : "";
  const candidates = p.candidates.length ? matchList({
    items: [{ title: out ? t("pb.candidatesIn") : t("pb.candidatesOut"), sub: "", value: t("pb.open_amount", { amount: eur(p.open) }),
      options: p.candidates.map((c) => ({ other: c, score: c.score, title: what(c), sub: about(c), value: `${money(c)} → ${eur(c.cents)}` })) }],
    labels: { accept: t("pb.link"), reject: t("pb.notThis"), sure: (n) => t("pb.sure", { n }) },
    onAccept: (_i, o) => send(go, "/api/paybacks/link", { ...ids(o.other) }),
    onReject: (_i, o) => send(go, "/api/paybacks/reject", ids(o.other)),
  }) : html`<p class="empty">${t("pb.noCandidates")}</p>`;
  const split = (n) => { if (n > 1) send(go, "/api/paybacks/expect", { id: r.id, cents: p.gross - Math.round(p.gross / n) }); };
  return html`<section class="ui-stack" aria-label=${t("tabs.paybacks")}>
    <h3>${out ? t("pb.paidBackTitle") : t("pb.paysBackTitle")}</h3>
    ${out && r.paidBack ? html`<p>${t("pb.netLine", { gross: eur(p.gross), back: eur(r.paidBack), net: eur(p.gross - r.paidBack) })}</p>` : ""}
    ${linked}
    ${p.open > 0 ? html`<form class="filters cluster cluster--end" @submit=${(e) => { e.preventDefault(); state.paybackSearch = e.target.elements.q.value; go.refresh(); }}>
      ${field(t("search"), html`<input class="input" type="search" name="q" maxlength="60" .value=${live(state.paybackSearch || "")}>`)}
      <button class="btn btn--sm" type="submit">${t("search")}</button></form>${candidates}` : ""}
    ${out ? html`<div class="filters cluster cluster--end">
      ${field(t("pb.expectBack"), html`<input class="input" inputmode="decimal" size="8" .value=${live(euros(p.expected))} @change=${(e) => send(go, "/api/paybacks/expect", { id: r.id, cents: e.target.value.trim() ? cents(e.target.value) ?? -1 : 0 })}>`)}
      </div>${choiceFilter({ label: t("pb.splitBetween"), multi: false, options: [2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: t("pb.peopleCount", { n }) })), onChange: ([n]) => split(Number(n)) })}${frontedForm(r, go)}${shareForm(r, go)}${ruleForm(r, go)}` : html`<div><button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, "/api/paybacks/reject", { inId: r.id })}>${t("pb.notPayback")}</button></div>`}
  </section>`;
}
