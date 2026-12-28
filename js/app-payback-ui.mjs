// Small pieces the payback views share: the call that changes something, and how an amount or candidate is written.
import { toast } from "/shared/js/feedback.mjs";
import { call, catName, date, eur } from "./ctx.mjs";
import { t } from "./i18n.mjs";

/** Sends a change, says what happened and draws the page again. */
export async function send(go, path, body, done = (/** @type {any} */ _out) => t("saved")) {
  try {
    const out = await call(path, body);
    toast(out.linked ? t("pb.autoLinked", { n: out.linked }) : done(out), { tone: "good" });
    go.refresh();
    return true;
  } catch (e) { toast(e.code === "over" ? t("pb.over") : e.code === "people" ? t("pb.needPeople") : e.message, { tone: "bad" }); return false; }
}
export const what = (r) => `${date(r.date)} · ${r.merchant}`;
export const about = (r) => [catName(r.category), r.description].filter(Boolean).join(" · ");
export const money = (r) => eur(r.amount, r.currency);
export const reasons = (list) => list.map((r) => t(`pb.reason.${r}`));
