// What every part of the page shares: the profile, the filters and the call to the server (always a POST body, never the URL).

import { groupPicker } from "/shared/js/group-picker.mjs";
import { defaultPeriod, periodLabel, periodRange } from "/shared/js/period-picker.mjs";
import { html } from "/shared/js/view.mjs";
import { categoryOf, GROUPS } from "./categories.mjs";
import { day, money } from "./format.mjs";
import { locale, t } from "./i18n.mjs";

export const HDR = { "Content-Type": "application/json", "x-finance-app": "1" };
export const state = {
  profile: "main", demo: "jane-doe", tab: "overview",
  hubCats: {},    // the owner's own category names, from the hub
  features: [],   // what this suite has (GET /api/profiles): payslips, letters, employer, fuel
  meta: { accounts: [], imports: [], memory: [] },
  // overview, transactions, recurring and fixed costs start on this calendar year; earlier years are kept and can be picked
  periods: { main: { mode: "year" }, review: { mode: "last12" }, recurring: { mode: "year" }, fixed: { mode: "year" } },
  paybacks: "suggestions", paybackSearch: "", filter: {}, page: 0, sort: "date", dir: -1, open: null,
};

export async function call(path, body = {}) {
  const r = await fetch(path, { method: "POST", headers: HDR, body: JSON.stringify({ profile: state.profile, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "HTTP " + r.status), { status: r.status, code: j.code });
  return j;
}

/** The newest date in the data: periods are counted back from it. */
export const newest = () => state.meta.accounts.map((a) => a.last).filter(Boolean).sort().at(-1);
export const periodKey = (tab = state.tab) => (tab === "review" || tab === "recurring" || tab === "fixed" ? tab : "main");
export const period = (tab) => {
  const key = periodKey(tab), p = state.periods[key];
  return p.at || !["month", "quarter", "year"].includes(p.mode) ? p : defaultPeriod(p.mode, newest());
};
export const range = (tab) => periodRange(period(tab), newest());
export const periodText = (tab) => periodLabel(period(tab), locale(), newest()) || t("modes.all");
/** The filter as the server gets it: what was clicked plus the dates of the period. */
export const filterFor = (tab) => ({ ...state.filter, ...range(tab) });

export const eur = (c, currency) => money(c, locale(), currency || "EUR");
/** Money with its direction: in with +, out with -, moved between own accounts with an arrow. */
export const signed = (c, kind, currency) => html`<span class=${kind === "transfer" ? "ui-amount--move" : c > 0 ? "ui-amount--in" : "ui-amount--out"}>${kind === "transfer" ? "⇄ " : ""}${c > 0 ? "+" : ""}${eur(c, currency)}</span>`;
export const date = (iso) => day(iso, locale());
export const catName = (id) => state.hubCats[id]?.[locale().startsWith("nl") ? "nl" : "en"] || t(`cat.${id}`);
export const toneClass = (id) => `ui-tone--${categoryOf(id).tone}`;
export const catTag = (id, title) => html`<span class=${`ui-tag ${toneClass(id)}`} title=${title || ""}><span aria-hidden="true">${categoryOf(id).icon}</span>${catName(id)}</span>`;
export const codeName = (code) => { const key = `code.${code}`, text = t(key); return code && text !== key ? text : t("code.unknown"); };
export const ruleText = (rule, detail) => t(`rule.${rule}`, { detail });
export const accountLabel = (iban) => state.meta.accounts.find((a) => a.iban === iban)?.name || iban;

/** The grouped category picker. With `groups` a whole group can be chosen too (a filter).
 * @param {{ id: string, value?: string, onPick: (id: string) => any, placeholder?: string, clear?: string, groups?: boolean }} o */
export function categoryPicker({ id, value = "", onPick, placeholder, clear, groups = false }) {
  const list = GROUPS.map((g) => ({ id: g.id, tone: g.tone, label: t(`group.${g.id}`), options: [
    ...(groups ? [{ id: `group:${g.id}`, label: t("allOf", { group: t(`group.${g.id}`) }), icon: "◼" }] : []),
    ...g.list.map((c) => ({ id: c.id, label: catName(c.id), icon: c.icon })),
  ] }));
  return groupPicker({ id, groups: list, value, onPick, labels: { placeholder: placeholder || t("choose"), search: t("findCategory"), clear, none: t("nothingFound") } });
}
