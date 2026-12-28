// Synthetic data only.

import assert from "node:assert/strict";
import { test } from "node:test";
import { toCsv } from "../lib/demo.mjs";
import { decode, parseRabo, splitRows, toCents, toDate } from "../lib/rabo-csv.mjs";

const one = (extra = {}) => ({ account: "NL00TEST0000000001", date: "2026-03-05", amount: -1234567, code: "bc", name: "Café Fictie", text: 'met "aanhaling", en komma', ...extra });

test("Dutch decimals become integer cents without float steps", () => {
  assert.equal(toCents("+1.234,56"), 123456);
  assert.equal(toCents("-3,5"), -350);
  assert.equal(toCents("0,29"), 29);
  assert.equal(toCents("-0,00"), 0);
  assert.equal(toCents("1234.56"), 123456);
  for (const bad of ["", "abc", "1,234,5", "12,345"]) assert.equal(toCents(bad), null, bad);
});
test("dates in both forms, impossible days refused", () => {
  assert.equal(toDate("2026-01-31"), "2026-01-31");
  assert.equal(toDate("31-01-2026"), "2026-01-31");
  assert.equal(toDate("2026-02-30"), null);
});
test("UTF-8 is read as UTF-8, other bytes as Windows-1252", () => {
  assert.deepEqual(decode(Buffer.from("é", "utf8")), { encoding: "utf-8", text: "é" });
  assert.deepEqual(decode(Buffer.from([0x45, 0xe9])), { encoding: "windows-1252", text: "Eé" });
  const p = parseRabo(Buffer.from(toCsv([one()]), "latin1"));
  assert.equal(p.encoding, "windows-1252");
  assert.equal(p.rows[0].name, "Café Fictie");
});
test("quoted cells, byte-order mark and field mapping", () => {
  const p = parseRabo(Buffer.from("﻿" + toCsv([one()]), "utf8"));
  assert.equal(p.rows.length, 1);
  const r = p.rows[0];
  assert.equal(r.amount, -1234567);
  assert.equal(r.seq, "000000000000000001");
  assert.equal(r.description, 'met "aanhaling", en komma');
  assert.equal(p.mapping.find((m) => m.field === "amount").header, "Bedrag");
  assert.equal(p.missing.length, 0);
});
test("semicolon files are read too", () => {
  assert.deepEqual(splitRows('a;"b;c"\n1;2\n', ";"), [["a", "b;c"], ["1", "2"]]);
});
test("a file from somewhere else is refused; a bad row is named by line number only", () => {
  assert.throws(() => parseRabo(Buffer.from("a,b\n1,2\n")), (e) => e.code === "notRabo" && e.status === 400);
  assert.throws(() => parseRabo(Buffer.from("")), (e) => e.code === "empty");
  const text = toCsv([one(), one({ date: "2026-03-06" })]).replace("2026-03-06", "geen datum");
  const p = parseRabo(Buffer.from(text));
  assert.equal(p.rows.length, 1);
  assert.deepEqual(p.errors, [{ line: 3, reason: "date" }]);
});
