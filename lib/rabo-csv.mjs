// Reads a Rabobank CSV export: encoding, delimiter, header mapping, Dutch decimals. Pure, no file access.
// Error texts name rows by number only, never their contents.

const fail = (message, code) => Object.assign(new Error(message), { status: 400, code });

export const MAX_ROWS = 100_000;

/** Field -> header names (Dutch export first, English export second). `required` fields must be present. */
export const FIELDS = [
  { key: "account", headers: ["IBAN/BBAN"], required: true },
  { key: "currency", headers: ["Munt", "Currency"], required: true },
  { key: "bic", headers: ["BIC"] },
  { key: "seq", headers: ["Volgnr", "Seq. no.", "Volgnummer"] },
  { key: "date", headers: ["Datum", "Date"], required: true },
  { key: "interestDate", headers: ["Rentedatum", "Value date"] },
  { key: "amount", headers: ["Bedrag", "Amount"], required: true },
  { key: "balance", headers: ["Saldo na trn", "Balance after trn", "Saldo na transactie"] },
  { key: "counterIban", headers: ["Tegenrekening IBAN/BBAN", "Counterparty IBAN/BBAN"] },
  { key: "name", headers: ["Naam tegenpartij", "Counterparty name"] },
  { key: "ultimateName", headers: ["Naam uiteindelijke partij", "Ultimate party name"] },
  { key: "initiatorName", headers: ["Naam initiërende partij", "Naam initierende partij", "Initiating party name"] },
  { key: "counterBic", headers: ["BIC tegenpartij", "Counterparty BIC"] },
  { key: "code", headers: ["Code"] },
  { key: "batchId", headers: ["Batch ID"] },
  { key: "txRef", headers: ["Transactiereferentie", "Transaction reference"] },
  { key: "mandateId", headers: ["Machtigingskenmerk", "Mandate reference"] },
  { key: "creditorId", headers: ["Incassant ID", "Creditor ID"] },
  { key: "paymentRef", headers: ["Betalingskenmerk", "Payment reference"] },
  { key: "desc1", headers: ["Omschrijving-1", "Description-1"] },
  { key: "desc2", headers: ["Omschrijving-2", "Description-2"] },
  { key: "desc3", headers: ["Omschrijving-3", "Description-3"] },
  { key: "returnReason", headers: ["Reden retour", "Reason for return"] },
  { key: "origAmount", headers: ["Oorspr bedrag", "Instructed amount"] },
  { key: "origCurrency", headers: ["Oorspr munt", "Instructed currency"] },
  { key: "rate", headers: ["Koers", "Rate"] },
];

/** UTF-8 (with or without byte-order mark) and UTF-16 when it really is; otherwise Windows-1252, which older exports use. */
export function decode(bytes) {
  const b = Buffer.from(bytes);
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return { encoding: "utf-16le", text: new TextDecoder("utf-16le").decode(b) };
  try { return { encoding: "utf-8", text: new TextDecoder("utf-8", { fatal: true }).decode(b) }; }
  catch { return { encoding: "windows-1252", text: new TextDecoder("windows-1252").decode(b) }; }
}

/** RFC 4180 style rows: quoted cells, doubled quotes, line breaks inside quotes. */
export function splitRows(text, delimiter) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 1) throw fail(`More than ${MAX_ROWS} rows`, "tooMany");
    } else cell += c;
  }
  if (quoted) throw fail("A quoted cell is never closed", "quote");
  row.push(cell);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

/** "+1.234,56" or "-3,5" or "1234.56" -> integer cents, without any float step. Returns null when it is not an amount. */
export function toCents(value) {
  let s = String(value ?? "").trim().replace(/[\s€]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const m = /^([+-])?(\d{1,13})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] || "").padEnd(2, "0") || 0);
  return m[1] === "-" && cents ? -cents : cents;
}

/** "2024-01-31", "31-01-2024" or "20240131" -> "2024-01-31", or null. */
export function toDate(value) {
  const s = String(value ?? "").trim();
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s), y, mo, d;
  if (m) [, y, mo, d] = m;
  else if ((m = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(s))) [, d, mo, y] = m;
  else return null;
  const t = new Date(Date.UTC(+y, +mo - 1, +d));
  return t.getUTCMonth() === +mo - 1 && t.getUTCDate() === +d ? `${y}-${mo}-${d}` : null;
}

const norm = (s) => String(s).trim().toLowerCase();
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Which header feeds which field (index -1 = not in the file). @returns {{ field: string, header: string | null, required: boolean, index: number }[]} */
export function mapHeader(header) {
  const at = new Map(header.map((h, i) => [norm(h), i]));
  return FIELDS.map((f) => {
    const name = f.headers.find((h) => at.has(norm(h)));
    return { field: f.key, header: name ?? null, required: !!f.required, index: name ? at.get(norm(name)) : -1 };
  });
}

/**
 * @returns {{ encoding: string, delimiter: string, mapping: any[], missing: string[], unknownHeaders: string[],
 *   rows: any[], errors: { line: number, reason: string }[], errorCount: number }}
 */
export function parseRabo(bytes) {
  const { encoding, text } = decode(bytes);
  const clean = text.replace(/^﻿/, "");
  const first = clean.slice(0, clean.indexOf("\n") + 1 || clean.length);
  const delimiter = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const all = splitRows(clean, delimiter);
  if (!all.length) throw fail("The file is empty", "empty");
  const header = all[0].map((h) => h.trim());
  const mapping = mapHeader(header);
  const missing = mapping.filter((m) => m.required && m.index < 0).map((m) => m.field);
  if (missing.length) throw fail("This is not a Rabobank CSV export (required columns are missing)", "notRabo");
  const used = new Set(mapping.map((m) => m.index));
  const unknownHeaders = header.filter((_, i) => !used.has(i)).map((h) => h.slice(0, 40));
  const at = Object.fromEntries(mapping.map((m) => [m.field, m.index]));
  const rows = [], errors = [];
  let errorCount = 0;
  for (let n = 1; n < all.length; n++) {
    const cells = all[n];
    const get = (k) => (at[k] >= 0 ? cells[at[k]] ?? "" : "");
    const date = toDate(get("date")), amount = toCents(get("amount"));
    const account = clip(get("account"), 34).replace(/ /g, "").toUpperCase();
    const reason = cells.length !== header.length ? "columns" : !account ? "account" : !date ? "date" : amount === null ? "amount" : null;
    if (reason) { errorCount++; if (errors.length < 50) errors.push({ line: n + 1, reason }); continue; }
    const origAmount = toCents(get("origAmount"));
    rows.push({
      line: n + 1, account, currency: clip(get("currency"), 3).toUpperCase() || "EUR", bic: clip(get("bic"), 11),
      seq: clip(get("seq"), 30), date, interestDate: toDate(get("interestDate")) || date, amount, balance: toCents(get("balance")),
      counterIban: clip(get("counterIban"), 34).replace(/ /g, "").toUpperCase(), name: clip(get("name"), 140),
      ultimateName: clip(get("ultimateName"), 140), initiatorName: clip(get("initiatorName"), 140), counterBic: clip(get("counterBic"), 11),
      code: clip(get("code"), 4).toLowerCase(), batchId: clip(get("batchId"), 60), txRef: clip(get("txRef"), 80),
      mandateId: clip(get("mandateId"), 60), creditorId: clip(get("creditorId"), 60), paymentRef: clip(get("paymentRef"), 60),
      description: clip([get("desc1"), get("desc2"), get("desc3")].map((d) => d.trim()).filter(Boolean).join(" "), 500),
      returnReason: clip(get("returnReason"), 80), origAmount, origCurrency: clip(get("origCurrency"), 3).toUpperCase(), rate: clip(get("rate"), 20),
    });
  }
  return { encoding, delimiter, mapping: mapping.map(({ index: _i, ...m }) => m), missing, unknownHeaders, rows, errors, errorCount };
}
