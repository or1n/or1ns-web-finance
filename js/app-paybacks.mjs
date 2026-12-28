// The paybacks tab: suggestions to confirm, what is still owed, and the rules and links.

import { matchList, paidLine } from "/shared/js/match-list.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { html } from "/shared/js/view.mjs";
import * as employerPay from "./app-employer-pay.mjs";
import * as fronted from "./app-fronted.mjs";
import { about, money, reasons, send, what } from "./app-payback-ui.mjs";
import { call, catTag, date, eur, state, toneClass } from "./ctx.mjs";
import { monthName } from "./format.mjs";
import { locale, t } from "./i18n.mjs";

const VIEWS = ["suggestions", "assign", "fronted", "employer", "owed", "rules"];

export async function load() {
  const view = state.paybacks ?? "suggestions";
  if (view === "employer") return { view, ...(await employerPay.load()) };
  if (view === "assign" || view === "fronted") return { view, ...(await fronted.load(view)) };
  if (view === "owed") {
    const [due, employer] = await Promise.all([call("/api/paybacks/owed"), state.features.includes("employer") ? call("/api/employer/summary") : { loans: { open: 0, items: [] } }]);
    return { view, ...due, ...employer };
  }
  if (view === "rules") return { view, ...(await call("/api/paybacks/rules", { page: state.page, size: 30 })) };
  return { view, ...(await call("/api/paybacks/suggest", { page: state.page, size: 20 })) };
}

const tile = (title, sub, tone, body) => tileView(title, body, { sub, cls: `ui-head-tone ui-tone--${tone}` });
const none = (text) => html`<p class="empty">${text}</p>`;
const pager = (d, go) => {
  const pages = Math.max(Math.ceil(d.total / d.size), 1);
  const turn = (step) => { state.page += step; go.refresh(); };
  return pages < 2 ? "" : html`<div class="cluster">
    <button class="btn btn--sm" type="button" ?disabled=${d.page <= 0} @click=${() => turn(-1)}>${t("previous")}</button>
    <span class="small muted">${t("pageOf", { page: d.page + 1, pages })}</span>
    <button class="btn btn--sm" type="button" ?disabled=${d.page + 1 >= pages} @click=${() => turn(1)}>${t("next")}</button></div>`;
};

function suggestions(d, go) {
  const items = d.items.map((s) => ({
    inId: s.in.id, title: what(s.in), sub: s.in.description, value: `+${money(s.in)}`,
    options: s.options.map((o) => ({ outId: o.out.id, cents: o.cents, score: o.score, title: what(o.out), sub: about(o.out), value: eur(o.cents), reasons: reasons(o.reasons) })),
  }));
  const list = matchList({
    items, labels: { accept: t("pb.link"), reject: t("pb.notThis"), dismiss: t("pb.notPayback"), sure: (n) => t("pb.sure", { n }) },
    onAccept: (i, o) => send(go, "/api/paybacks/link", { inId: i.inId, outId: o.outId, confidence: o.score }),
    onReject: (i, o) => send(go, "/api/paybacks/reject", { inId: i.inId, outId: o.outId }),
    onDismiss: (i) => send(go, "/api/paybacks/reject", { inId: i.inId }),
  });
  return tile(t("pb.suggestTitle"), t("pb.suggestSub"), 2, html`
    <div class="split"><p>${t("pb.suggestCount", { n: d.total, high: d.high, open: d.open })}</p>
      <button class="btn" type="button" @click=${() => send(go, "/api/paybacks/match", {}, () => t("pb.nothingSure"))}>${t("pb.matchNow")}</button></div>
    ${items.length ? list : none(t("pb.noSuggestions"))}${pager(d, go)}`);
}

const grid = (head, rows) => html`<div class="table-wrap"><table class="sort-table"><thead><tr>${head.map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`;
const open = (go, id) => html`<button class="btn btn--sm" type="button" @click=${() => go.openTx(id)}>${t("pb.open")}</button>`;

function employer(d, go) {
  const f = d.financed, l = d.loans;
  const costs = f.items.length ? html`<p><strong>${t("em.totals", { paid: eur(f.paid), back: eur(f.reimbursed), net: eur(f.net) })}</strong></p>
    <div class="cluster"><button class="btn btn--sm" type="button" @click=${() => send(go, "/api/employer/match", {}, (out) => t("pb.autoLinked", { n: out.linked }))}>${t("em.match")}</button></div>
    ${grid([t("date"), t("merchant"), t("em.paid"), t("em.reimbursed"), t("em.own"), t("em.state"), ""], f.items.map((i) => html`<tr><td>${date(i.date)}</td><td data-no-translate>${i.merchant}</td>
      <td class="num">${eur(i.paid)}</td><td class="num">${eur(i.reimbursed)}</td><td class="num">${eur(i.net)}</td><td><span class="badge badge--muted">${t(`em.status.${i.status}`)}</span></td><td>${open(go, i.id)}</td></tr>`))}` : none(t("em.none"));
  const lent = l.items.length ? grid([t("name"), t("from"), t("em.lent"), t("em.repaid"), t("pb.stillOwed"), ""], l.items.map((x) => html`<tr><td data-no-translate>${x.name}</td><td>${date(x.since)}</td>
    <td class="num">${eur(x.lent)}</td><td class="num">${eur(x.repaid)}</td><td class="num"><strong>${eur(x.open)}</strong></td><td>${open(go, x.id)}</td></tr>`)) : none(t("em.noLoans"));
  return html`${tile(t("em.title"), t("em.sub"), 2, costs)}${tile(t("em.loans"), t("em.loansSub"), 6, lent)}`;
}

function owed(d, go) {
  const share = (s) => tile(s.name, t("pb.sharedSub", { merchant: s.merchant, date: date(s.since) }), 5, html`
    <p><strong>${t("pb.owedTotal", { amount: eur(s.total) })}</strong>${s.owed.filter((o) => o.cents > 0).map((o) => html` · <span data-no-translate>${o.name}</span> ${eur(o.cents)}`)}</p>
    ${s.periods.length ? s.periods.map((p) => html`<div class="ui-stack"><div class="small muted">${monthName(p.date.slice(0, 7), locale())} · ${date(p.date)} · ${eur(p.amount)}</div>
      ${p.people.map((x) => paidLine({ label: x.name, paid: x.paid, total: x.expected, text: x.paid >= x.expected ? t("pb.paid", { amount: eur(x.paid) }) : t("pb.ofPaid", { paid: eur(x.paid), total: eur(x.expected) }) }))}</div>`) : none(t("nothingHere"))}`);
  const expected = d.expected.length ? html`<div class="table-wrap"><table class="sort-table"><thead><tr><th>${t("date")}</th><th>${t("merchant")}</th><th>${t("category")}</th><th class="num">${t("pb.expected")}</th><th class="num">${t("pb.received")}</th><th class="num">${t("pb.stillOwed")}</th><th></th></tr></thead>
    <tbody>${d.expected.map((e) => html`<tr class=${`ui-row-tone ${toneClass(e.category)}`}><td>${date(e.date)}</td><td data-no-translate>${e.merchant}</td><td>${catTag(e.category)}</td>
      <td class="num">${eur(e.expected)}</td><td class="num">${eur(e.paid)}</td><td class="num"><strong>${eur(e.open)}</strong></td>
      <td><button class="btn btn--sm" type="button" @click=${() => go.openTx(e.id)}>${t("pb.open")}</button></td></tr>`)}</tbody></table></div>` : none(t("pb.noExpected"));
  return html`<section class="ui-card ui-card--pad"><p><strong>${t("pb.owedTotal", { amount: eur(d.total + d.loans.open) })}</strong></p></section>
    ${state.features.includes("employer") ? employer(d, go) : ""}
    ${d.shares.length ? d.shares.map(share) : ""}
    ${tile(t("pb.oneOffTitle"), t("pb.oneOffSub"), 3, expected)}
    ${d.shares.length ? "" : html`<section class="ui-card ui-card--pad">${none(t("pb.noShares"))}</section>`}`;
}

function rules(d, go) {
  const day = (n) => new Intl.DateTimeFormat(locale(), { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 1, 1 + n)));
  const remove = (path, id) => html`<button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, path, { id })}>${t("remove")}</button>`;
  const shared = d.shares.map((s) => html`<tr><td data-no-translate>${s.name}</td><td data-no-translate>${s.merchant}</td>
    <td data-no-translate>${s.people.map((p) => `${p.name} ${eur(p.cents)}`).join(", ")}</td><td>${date(s.since)}</td><td>${remove("/api/paybacks/share/delete", s.id)}</td></tr>`);
  const group = d.rules.map((r) => html`<tr><td data-no-translate>${r.name}</td><td data-no-translate>${r.merchant}</td>
    <td>${[r.weekday >= 0 ? day(r.weekday) : t("pb.anyDay"), t("pb.withinDays", { n: r.days }), r.maxCents ? t("pb.atMost", { amount: eur(r.maxCents) }) : "", r.words].filter(Boolean).join(" · ")}</td>
    <td>${r.auto ? t("pb.auto") : t("pb.asks")}</td><td>${remove("/api/paybacks/rule/delete", r.id)}</td></tr>`);
  const table = (head, rows) => (rows.length ? html`<div class="table-wrap"><table class="sort-table"><thead><tr>${head.map((h) => html`<th>${h}</th>`)}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : none(t("pb.noRules")));
  const links = d.links.map((l) => html`<tr><td>${date(l.inDate)}</td><td data-no-translate>${l.payer}</td><td>${date(l.outDate)}</td><td data-no-translate>${l.shop}</td>
    <td class="num">${eur(l.cents)}</td><td><span class="badge badge--muted">${t(`pb.source.${l.source}`)}</span></td>
    <td><button class="btn btn--ghost btn--sm" type="button" @click=${() => send(go, "/api/paybacks/unlink", { inId: l.inId, outId: l.outId })}>${t("pb.unlink")}</button></td></tr>`);
  return html`${tile(t("pb.sharedTitle"), t("pb.sharedHow"), 5, table([t("name"), t("merchant"), t("pb.people"), t("from")], shared))}
    ${tile(t("pb.groupTitle"), t("pb.groupHow"), 3, table([t("name"), t("merchant"), t("pb.when"), t("pb.linking")], group))}
    ${tile(t("pb.linksTitle"), t("count", { n: d.total }), 2, html`${links.length ? table([t("date"), t("pb.from"), t("date"), t("merchant"), t("amount"), t("pb.how")], links) : none(t("pb.noLinks"))}${pager(d, go)}`)}`;
}

export function view(d, go) {
  const pick = (id) => { state.paybacks = id; state.page = 0; employerPay.reset(); go.reload(); };
  return html`<div class="seg" role="group" aria-label=${t("tabs.paybacks")}>${VIEWS.filter((id) => id !== "employer" || state.features.includes("employer")).map((id) => html`<button type="button" class="seg__btn" aria-pressed=${String(d.view === id)} @click=${() => pick(id)}>${t(`pb.view.${id}`)}</button>`)}</div>
    ${d.view === "employer" ? employerPay.view(d, go) : d.view === "assign" ? fronted.assignView(d, go) : d.view === "fronted" ? fronted.peopleView(d, go) : d.view === "owed" ? owed(d, go) : d.view === "rules" ? rules(d, go) : suggestions(d, go)}`;
}
