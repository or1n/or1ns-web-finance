// The transactions tab: a server-paged table, one row's full record with the reason for its category, and CSV export.

import { toast } from "/shared/js/feedback.mjs";
import { sortHead } from "/shared/js/sort-head.mjs";
import { html } from "/shared/js/view.mjs";
import { paybackPanel } from "./app-payback-record.mjs";
import { accountLabel, call, categoryPicker, catTag, codeName, date, eur, filterFor, ruleText, signed, state, toneClass } from "./ctx.mjs";
import { shortIban } from "./format.mjs";
import { t } from "./i18n.mjs";

export async function load() {
  const list = await call("/api/transactions", { filter: filterFor("transactions"), page: state.page, size: 50, sort: state.sort, dir: state.dir });
  const open = state.open ? await call("/api/transaction", { id: state.open }).catch(() => null) : null;
  const paybacks = open ? await call("/api/paybacks/tx", { id: open.id, q: state.paybackSearch }).catch(() => null) : null;
  return { ...list, open, paybacks };
}

export async function exportCsv() {
  const { csv } = await call("/api/export", { filter: filterFor("transactions") });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "transactions.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

let remember = true;

function record(r, p, go) {
  const refresh = go.refresh;
  const rows = [
    [t("account"), accountLabel(r.account)], [t("date"), date(r.date)], [t("interestDate"), date(r.interestDate)], [t("amount"), eur(r.amount, r.currency)],
    [t("balanceAfter"), r.balance == null ? "" : eur(r.balance, r.currency)], [t("bankCode"), r.code ? `${r.code}: ${codeName(r.code)}` : ""],
    [t("name"), r.name], [t("fx.whatFor"), r.note], [t("otherParty"), [r.ultimateName, r.initiatorName].filter(Boolean).join(", ")], [t("counterAccount"), [r.counterIban, r.counterBic].filter(Boolean).join(" ")],
    [t("description"), r.description], [t("original"), r.origAmount == null || !r.origCurrency ? "" : `${eur(r.origAmount, r.origCurrency)} ${r.rate}`],
    [t("returnReason"), r.returnReason], [t("mandate"), r.mandateId], [t("creditorId"), r.creditorId], [t("paymentRef"), r.paymentRef], [t("txRef"), r.txRef], [t("sequence"), r.seq],
  ].filter(([, v]) => v);
  const send = async (path, body) => {
    try {
      const out = await call(path, body);
      toast(out.applied === undefined ? t("saved") : t("applied", { n: out.applied }), { tone: "good" });
      refresh();
    } catch (err) { toast(err.message, { tone: "bad" }); }
  };
  return html`<div class="ui-stack">
    <p><strong>${t("why")}:</strong> ${ruleText(r.rule, r.detail)}</p>
    <div class="cluster cluster--end">
      <div class="field"><span class="field__label">${t("category")}</span>${categoryPicker({ id: "record", value: r.category, onPick: (category) => send("/api/categorise", { id: r.id, category, remember }) })}</div>
      <label class="check"><input type="checkbox" .checked=${!!r.sub} @change=${(e) => send("/api/subscription", { id: r.id, sub: e.target.checked, remember })}> ${t("subscription")}</label>
      <label class="check" title=${t("rememberHint")}><input type="checkbox" .checked=${remember} @change=${(e) => { remember = e.target.checked; }}> ${t("remember")}</label>
      ${r.counterIban && r.counterIban !== r.account && (!r.counterOwn || r.counterMarked) ? html`<button class="btn" type="button" title=${t("mineHint")} @click=${() => send("/api/own-account", { iban: r.counterIban, on: !r.counterMarked })}>${r.counterMarked ? t("notMine") : t("mine")}</button>` : ""}
      ${state.features.includes("employer") && r.amount < 0 && (r.kind === "expense" || r.financed) ? html`<label class="check"><input type="checkbox" .checked=${r.financed} @change=${(e) => send("/api/employer/mark", { id: r.id, on: e.target.checked })}> ${t("em.mark")}</label>` : ""}
      <button class="btn btn--ghost" type="button" @click=${() => { state.open = null; refresh(); }}>${t("close")}</button>
    </div>
    ${paybackPanel(r, p, go)}
    <dl class="ui-fieldgrid">${rows.map(([k, v]) => html`<div><dt class="small muted">${k}</dt><dd data-no-translate>${v}</dd></div>`)}</dl>
  </div>`;
}

export function view(d, go) {
  const pages = Math.max(Math.ceil(d.total / d.size), 1);
  const head = (key, label, num) => sortHead({ key, label, num, first: num || key === "date" || key === "sub" ? -1 : 1, sort: { key: state.sort, dir: state.dir }, onSort: (next) => { state.sort = next.key; state.dir = next.dir; state.page = 0; go.refresh(); } });
  const turn = (step) => { state.page += step; state.open = null; go.refresh(); };
  return html`<section class="ui-card ui-card--pad ui-stack">
    <div class="split">
      <p>${t("count", { n: d.total })} · <span class="ui-amount--in">+${eur(d.income)}</span> · <span class="ui-amount--out">${eur(d.spent)}</span> · <strong>${t("net")} ${eur(d.sum)}</strong>${d.paidBack ? html` · ${t("pb.paidBackTotal", { amount: eur(d.paidBack) })}` : ""}${d.moved ? html` · <span class="ui-amount--move">⇄ ${t("moved")} ${eur(d.moved)}</span>` : ""}</p>
      <button class="btn" type="button" ?disabled=${!d.total} @click=${() => exportCsv().catch((e) => toast(e.message, { tone: "bad" }))}>${t("exportCsv")}</button>
    </div>
    ${d.open ? record(d.open, d.paybacks, go) : ""}
    ${d.rows.length ? html`<div class="table-wrap"><table class="sort-table">
      <thead><tr>${head("date", t("date"))}${head("amount", t("amount"), true)}${head("merchant", t("merchant"))}${head("category", t("category"))}${head("sub", t("subscription"))}${head("account", t("account"))}${head("description", t("description"))}</tr></thead>
      <tbody>${d.rows.map((r) => html`<tr class=${`ui-row-tone ${toneClass(r.category)}`}>
        <td>${date(r.date)}</td>
        <td class="num">${signed(r.amount, r.kind, r.currency)}${r.paidBack ? html`<div class="small muted">${t("pb.netShort", { net: eur(r.net, r.currency) })}</div>` : ""}${r.usedBack ? html`<div class="small muted">${r.usedBack >= r.amount ? t("pb.isPayback") : t("pb.partPayback", { amount: eur(r.usedBack, r.currency) })}</div>` : ""}${r.forOthers ? html`<div class="small muted">${t("fr.short", { amount: eur(r.forOthers, r.currency) })}</div>` : ""}</td>
        <td><button type="button" class="btn btn--ghost btn--sm" aria-expanded=${String(state.open === r.id)} @click=${() => { state.open = state.open === r.id ? null : r.id; state.paybackSearch = ""; go.refresh(); }} data-no-translate>${r.merchant || r.code}</button></td>
        <td>${catTag(r.category, ruleText(r.rule, r.detail))}</td>
        <td>${r.sub ? html`<span class="ui-tag ui-tone--4"><span aria-hidden="true">🔁</span>${t("yes")}</span>` : ""}</td>
        <td class="small" title=${r.account} data-no-translate>${state.meta.accounts.find((a) => a.iban === r.account)?.name || shortIban(r.account)}</td>
        <td class="small muted" title=${r.description} data-no-translate>${r.description.length > 60 ? r.description.slice(0, 60) + "..." : r.description}</td>
      </tr>`)}</tbody></table></div>` : html`<p class="empty">${state.meta.accounts.length ? t("noMatch") : t("empty")}</p>`}
    <div class="cluster">
      <button class="btn btn--sm" type="button" ?disabled=${d.page <= 0} @click=${() => turn(-1)}>${t("previous")}</button>
      <span class="small muted">${t("pageOf", { page: d.page + 1, pages })}</span>
      <button class="btn btn--sm" type="button" ?disabled=${d.page + 1 >= pages} @click=${() => turn(1)}>${t("next")}</button>
    </div>
  </section>`;
}
