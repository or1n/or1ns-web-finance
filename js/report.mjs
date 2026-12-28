// The period report: totals, income against spending over time, categories, merchants and fixed costs, on A4.

import { toast } from "/shared/js/feedback.mjs";
import { periodRange, stepPeriod } from "/shared/js/period-picker.mjs";
import { printReport } from "/shared/js/report-sheet.mjs";
import { html } from "/shared/js/view.mjs";
import { call, catName, date, eur, filterFor, newest, period, periodText } from "./ctx.mjs";
import { monthName } from "./format.mjs";
import { locale, t } from "./i18n.mjs";

async function make() {
  const value = period("overview"), filter = filterFor("overview");
  const end = filter.to || newest(), from = new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 12, 1)).toISOString().slice(0, 10);
  const earlier = ["month", "quarter", "year"].includes(value.mode) ? periodRange(stepPeriod(value, -1)) : null;
  const [now, before, trend, fixed] = await Promise.all([
    call("/api/overview", { filter }), earlier ? call("/api/overview", { filter: { ...filter, ...earlier } }) : { count: 0 },
    // a short period shows the year up to its end, a longer one itself
    call("/api/overview", { filter: { ...filter, from: filter.from && filter.from < from ? filter.from : from, to: end } }), call("/api/fixed", { filter }),
  ]);
  if (!now.count) return toast(t("noMatch"), { tone: "warn" });
  const title = periodText("overview");
  printReport({
    file: `${t("report")} ${title}`, title, subtitle: t("report"), meta: date(new Date().toISOString().slice(0, 10)),
    stats: [{ label: t("income"), value: eur(now.income), tone: "good" }, { label: t("spending"), value: eur(now.spending), tone: "bad" }, { label: t("net"), value: eur(now.net), tone: "accent" },
      ...(now.paidBack ? [{ label: t("pb.paidBackLabel"), value: eur(now.paidBack) }] : []),
      ...(before.count ? [{ label: t("vsPrevious"), value: (now.spending >= before.spending ? "+" : "") + eur(now.spending - before.spending) }] : [])],
    sections: [
      { title: t("byMonth"), full: true, columns: { groups: trend.months.slice(-24).map((m) => ({ label: monthName(m.month, locale()), values: [Number(m.income), Number(m.spending)] })), series: [t("income"), t("spending")] } },
      { title: t("byCategory"), bars: now.categories.filter((c) => c.spent > 0).slice(0, 12).map((c) => ({ label: catName(c.category), value: c.spent, text: eur(c.spent) })) },
      { title: t("byMerchant"), bars: now.merchants.filter((m) => m.spent > 0).slice(0, 12).map((m) => ({ label: m.merchant, value: m.spent, text: eur(m.spent) })) },
      ...(fixed.merchants.length ? [{ title: t("fixedTitle"), full: true, table: { head: [t("merchant"), t("category"), t("amount")], rows: [...fixed.merchants].sort((a, b) => b.total - a.total).slice(0, 14).map((m) => [m.merchant, catName(m.category), eur(m.total)]),
        foot: [t("total"), "", eur(fixed.total)], num: [2] } }] : []),
    ],
    footer: t("reportFooter"),
  });
}

/** The report button above the overview: it prints the chosen period. */
export function reportBar() {
  return html`<section class="ui-card ui-card--pad"><div class="split"><strong>${periodText("overview")}</strong>
    <button type="button" class="btn" @click=${() => make().catch((e) => toast(e.message, { tone: "bad" }))}>${t("reportPdf")}</button>
  </div></section>`;
}
