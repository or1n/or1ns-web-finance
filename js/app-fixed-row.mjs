// What the owner can say about a fixed cost, in the fixed costs and recurring tables: what it is for, and whether it is one.

import { inlineEdit } from "/shared/js/inline-edit.mjs";
import { html } from "/shared/js/view.mjs";
import { send } from "./app-payback-ui.mjs";
import { t } from "./i18n.mjs";

const STATES = ["", "yes", "cancelled", "no"];

export const noteCell = (row, go) => inlineEdit({ value: row.note, label: t("fx.whatFor"), placeholder: t("fx.addNote"), onSave: (note) => send(go, "/api/fixed/mark", { k: row.k, note }) });
export const stateCell = (row, go) => html`<select class="select" aria-label=${t("fx.status")} @change=${(e) => send(go, "/api/fixed/mark", { k: row.k, state: e.target.value })}>
  ${STATES.map((s) => html`<option value=${s} ?selected=${row.state === s}>${t(`fx.state.${s || "found"}`)}</option>`)}</select>`;
/** The rows marked "not a fixed cost", with the way back. */
export const hiddenList = (hidden, go) => (hidden?.length ? html`<details><summary>${t("fx.hidden", { n: hidden.length })}</summary><div class="cluster">${hidden.map((h) => html`<button type="button" class="chip chip--pill" title=${t("fx.restore")} @click=${() => send(go, "/api/fixed/mark", { k: h.k, state: "" })}><span data-no-translate>${h.merchant}</span> ↺</button>`)}</div></details>` : "");
