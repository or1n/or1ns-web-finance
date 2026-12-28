// The assign form picks the repaid payment with buttons (shared/js/choice-filter.mjs), not a drop-down. Made-up rows only.

import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { test } from "node:test";

const SHARED = new URL("../../../shared/", import.meta.url);
nodeModule.registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith("/shared/") ? new URL(specifier.slice("/shared/".length), SHARED).href : specifier, context);
  },
});
const { assignView } = await import("../js/app-fronted.mjs");

// the lit template written out, and every handler in it by the name of its event
function read(v, out = { text: "", on: [] }) {
  if (Array.isArray(v)) v.forEach((x) => read(x, out));
  else if (v?.strings) v.strings.forEach((s, i) => {
    out.text += s;
    if (i >= v.values.length) return;
    const event = /@(\w+)=$/.exec(s)?.[1];
    if (event) out.on.push([event, v.values[i]]); else read(v.values[i], out);
  });
  else if (typeof v === "string" || typeof v === "number") out.text += v;
  return out;
}

test("a payment is picked with a button and sent with the form", async () => {
  const pay = (id, merchant) => ({ id, date: "2026-03-01", amount: -1200, currency: "EUR", merchant });
  const d = { older: false, total: 1, page: 0, size: 20, names: [], items: [{ id: 7, date: "2026-03-02", amount: 1200, currency: "EUR", merchant: "Fictie", description: "made up", person: "Kim Voorbeeld", options: [pay(3, "Winkel Een"), pay(4, "Winkel Twee")] }] };
  let drawn = 0;
  const go = { draw: () => { drawn++; }, refresh() {}, reload() {} };
  const sent = [];
  globalThis.fetch = (path, init) => { sent.push([path, JSON.parse(String(init?.body))]); return new Promise(() => {}); };
  const view = () => read(assignView(d, go));
  const submit = () => view().on.find(([e]) => e === "submit")[1]({ preventDefault() {}, target: { elements: { person: { value: "Kim Voorbeeld" } } } });

  assert.doesNotMatch(view().text, /<select/);
  assert.match(view().text, /class=ui-choice/);
  submit();
  assert.equal(sent.at(-1)[1].outId, 0);
  // the buttons follow the "older years" button: none, then each payment
  const clicks = () => view().on.filter(([e]) => e === "click").map(([, f]) => f);
  clicks()[3]();
  assert.equal(drawn, 1);
  submit();
  assert.deepEqual([sent.at(-1)[0], sent.at(-1)[1].inId, sent.at(-1)[1].outId], ["/api/fronted/assign", 7, 4]);
  clicks()[3]();
  submit();
  assert.equal(sent.at(-1)[1].outId, 0);
});
