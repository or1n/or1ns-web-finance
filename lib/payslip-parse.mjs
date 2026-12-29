// Payment documents to one shape, recognised by their terms: a "Loonstrook" with permanent and incidental rows, a
// "Salarisspecificatie", a "Betaalspecificatie" and an annual statement ("Jaaropgaaf"). Sender rules are data (SENDERS).
// Money is integer cents. Only pay figures and the employer are kept: no name, BSN or account number.

import { own } from "./own.mjs";
import { pdfItems, pdfLines } from "../../../shared/node/pdf-text.mjs";

const fail = (code) => Object.assign(new Error(code), { status: 400, code });
export const LINE_TYPES = ["income", "reimbursement", "deduction", "tax", "info"];

const AMOUNT = /^-?(\d{1,3}(\.\d{3})+|\d+),\d{2}-?$/;
const toCents = (s) => { const v = Number(s.replace(/[.-]/g, "").replace(",", "")); return s.startsWith("-") || s.endsWith("-") ? -v : v; };

/** The amounts of a row, left to right, with where they end; a minus sign printed apart is taken along. */
function amounts(cells) {
  const out = [];
  let minus = null;
  for (const c of cells) {
    if (c.text === "-") { minus = c; continue; }
    for (const [i, part] of c.text.split(" ").entries()) {
      if (!AMOUNT.test(part)) continue;
      const cents = toCents(part);
      out.push({ cents: i === 0 && minus && c.x - minus.end < 8 ? -Math.abs(cents) : cents, x: c.x, end: c.end });
    }
    minus = null;
  }
  return out;
}

// travel, internet, home working and declared costs pay back what was spent: not income. Overtime "vergoeding" is pay.
const REPAID = /REIZEN|REISK|WOON.?WERK|KILOMETER|KM.?VERG|INTERNET|THUISWERK|DECLAR|ONKOST|VERHUIS|STUDIEKOST/i;
const TRAVEL = /REIZEN|REISK|WOON.?WERK|KILOMETER|KM.?VERG|BRANDSTOF|BENZINE/i;
export const isTravel = (name) => TRAVEL.test(name) && !/UITRUIL/i.test(name);

export function typeOf(name, cents) {
  if (/LOONHEFFING|LOONBELASTING/i.test(name)) return "tax";
  if (/PREMIE|INHOUDING|AANKOOP|VORD|REEDS UITBETAALD|TERUGBET/i.test(name)) return "deduction";
  if (REPAID.test(name) && !/UITRUIL/i.test(name)) return "reimbursement";
  return cents < 0 && !/SALARIS|IKB|TOELAGE|TOESLAG|UITKERING/i.test(name) ? "deduction" : "income";
}

const sum = (list) => list.reduce((s, x) => s + x.cents, 0);
const isDate = (t) => /^\d{2}-\d{2}-\d{4}$/.test(t ?? "");
const iso = (t) => t.split("-").reverse().join("-");

function payrollSlip(rows) {
  const slip = { employer: own.employerName || "Loonstrook", period: "", payDate: "", cum: {}, lines: [] };
  const text = (r) => r.cells.map((c) => c.text).join(" ");
  const stand = rows.map(text).join("\n").match(/Standdatum:\s*(\d{2}-\d{2}-\d{4})/);
  if (stand) slip.payDate = iso(stand[1]);

  const CUM = { "LOON IN GELD": "wageInMoney", "GRONDSLAG UNIFORM LOONBEGRIP": "taxable", "LOONHEFFING": "tax", "ONBELASTE REISKOSTENVERG": "travel", "IKB OPBOUW": "ikb" };
  let section = "", net = null, salaryFrom = "", lastFrom = "", taxable = 0;
  for (const r of rows) {
    const first = r.cells[0]?.text ?? "", line = text(r);
    if (first === "CUMULATIEVEN") { section = "cum"; continue; }
    if (first.startsWith("PERIODE ") || first.startsWith("AFWIJKENDE")) { section = ""; continue; }
    if (/OMSCHRIJVING (PERMANENT|INCIDENTEEL)/.test(line)) { section = "lines"; continue; }
    if (first === "VORDERINGEN") { section = "claims"; continue; }
    if (first === "CODE") { section = ""; continue; }
    if (line.includes("UITBETALING TOTAAL")) { net = amounts(r.cells).at(-1)?.cents ?? net; continue; }
    if (section === "cum") {
      r.cells.forEach((c, i) => {
        const key = CUM[c.text], next = r.cells[i + 1];
        const value = key && next ? amounts([next])[0] : null;
        if (value) slip.cum[key] = key === "tax" ? Math.abs(value.cents) : value.cents;
      });
    } else if (section === "lines" && isDate(first) && isDate(r.cells[1]?.text)) {
      const name = r.cells[2]?.text ?? "", values = amounts(r.cells.slice(3));
      const paid = values.find((v) => v.end > 535), base = values.find((v) => v.end <= 535);
      const from = iso(first);
      if (from > lastFrom) lastFrom = from;
      if (/GRONDSLAG/.test(name)) { taxable += sum(values); continue; }
      if (!paid) continue;
      if (name === "SALARIS" && from > salaryFrom) salaryFrom = from;
      slip.lines.push({ name, cents: paid.cents, type: typeOf(name, paid.cents) });
    } else if (section === "claims") {
      const value = amounts(r.cells).at(-1);
      if (value && !/^Saldo/i.test(first)) slip.lines.push({ name: first, cents: value.cents, type: "info" });
    }
  }
  slip.period = (salaryFrom || lastFrom).slice(0, 7);
  if (!slip.period || net === null || !slip.lines.length) throw fail("payslipLayout");
  slip.net = net;
  slip.taxable = taxable;
  return slip;
}

const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

/** The sender named on a salary specification: the line under "Afzender:". */
function senderOf(rows) {
  const i = rows.findIndex((r) => r.cells[0]?.text.startsWith("Afzender"));
  return (i >= 0 && rows[i + 1]?.cells.filter((c) => c.x < 260).map((c) => c.text).join(" ").slice(0, 80)) || "Salarisspecificatie";
}

function specification(rows) {
  const slip = { employer: senderOf(rows), period: "", payDate: "", cum: {}, lines: [] };
  const after = (label) => {
    for (const r of rows) {
      const i = r.cells.findIndex((c) => c.text.startsWith(label));
      if (i >= 0) return r.cells.slice(i).map((c) => c.text).join("").slice(label.length).replace(/\s/g, "");
    }
    return "";
  };
  const date = after("Tabeldatum").replace(/\D/g, "");
  if (date.length === 8) slip.payDate = `${date.slice(4)}-${date.slice(2, 4)}-${date.slice(0, 2)}`;
  const number = Number(/^\d{1,2}/.exec(after("Periodenummer"))?.[0] ?? 0);
  const month = number >= 1 && number <= 12 ? number : Number(slip.payDate.slice(5, 7));
  if (slip.payDate && month) slip.period = `${slip.payDate.slice(0, 4)}-${String(month).padStart(2, "0")}`;

  let section = "", net = null, taxable = null;
  for (const r of rows) {
    const line = r.cells.map((c) => c.text).join(" ");
    if (/^OVERZICHT/.test(line)) { section = "period"; continue; }
    if (/^TOTALEN/.test(line)) { section = "totals"; continue; }
    const label = [];
    let end = null;
    for (const c of r.cells) {
      if (c.x >= 260 || amounts([c]).length) break;
      // the letters of one word can come in pieces that overlap
      label.push((end !== null && c.x > end + 1 ? " " : "") + c.text);
      end = c.end;
    }
    const name = label.join("").trim().replace(/^Vaka-?ntie-?urentoeslag/, "Vakantie-urentoeslag").replace("bijztarover", "bijzonder tarief"), values = amounts(r.cells);
    if (section === "totals") {
      // year to date stands left of the middle
      const value = values.find((v) => v.end < 300);
      if (value && /^Heffingsloon/.test(name)) slip.cum.taxable = value.cents;
      if (value && /^Inhouding/.test(name)) slip.cum.tax = Math.abs(value.cents);
      continue;
    }
    if (section !== "period" || !values.length || !name) continue;
    const total = values.at(-1);
    if (/^Heffingsloon/.test(name)) taxable = values.find((v) => v.end > 430)?.cents ?? taxable;
    else if (/^Netto ?loon/.test(name)) net = total.cents;
    else if (/^Subtotaal/.test(name)) continue;
    else if (/^Geres/.test(name)) slip.lines.push({ name: "Gereserveerd vakantiegeld", cents: total.cents, type: "info" });
    else if (total.end > 490) slip.lines.push({ name: name.slice(0, 80), cents: total.cents, type: typeOf(name, total.cents) });
  }
  if (!slip.period || net === null || !slip.lines.length) throw fail("payslipLayout");
  slip.net = net;
  slip.taxable = taxable ?? 0;
  return slip;
}

// Who sent a specification or statement, by a word its text holds (your own list); anything else is named after its kind.
export const senderByTerm = (all) => own.senders.find(([term]) => all.includes(term))?.[1] ?? "Uitkering";
const compact = (rows) => rows.map((r) => r.cells.map((c) => c.text).join("")).join("").replace(/\s/g, "").toUpperCase();

/** "99 maand 9999" in a text, as yyyy-mm-dd, or "". */
function dutchDay(text) {
  const m = new RegExp(`(\\d{1,2}) (${MONTHS.join("|")}) (20\\d\\d)`, "i").exec(text);
  return m ? `${m[3]}-${String(MONTHS.indexOf(m[2].toLowerCase()) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

/** The amount of a specification row (the tariff column may follow it); a minus sign may follow the figure. */
function lastAmount(cells) {
  const found = cells.map((c) => c.text.split(" ")).filter(([figure]) => AMOUNT.test(figure)).at(-1);
  if (!found) return null;
  return found[1] === "-" ? -Math.abs(toCents(found[0])) : toCents(found[0]);
}

/** A "Betaalspecificatie": gross rows, wage tax, then net extras. */
function paymentSpecification(rows, employer) {
  const slip = { employer, period: "", payDate: "", cum: {}, lines: [] };
  const text = (r) => r.cells.map((c) => c.text).join(" ");
  const all = rows.map(text);
  slip.payDate = dutchDay(all.find((l) => /wordt rond/.test(l)) ?? "") || dutchDay(all.find((l) => dutchDay(l) && l.length < 25) ?? "");
  let section = "", net = null, gross = null, uitkeringEnd = "", anyEnd = "";
  for (const r of rows) {
    const line = text(r), value = lastAmount(r.cells);
    if (/^Wet\b.*\bBedrag\b/.test(line)) { section = "gross"; continue; }
    if (/^Totaal bruto/.test(line)) { gross = value; section = "tax"; continue; }
    if (/^Totaal netto/.test(line)) { net = value; section = ""; continue; }
    // a subtotal of the rows above; without benefit rows (a yearly extra only) it can carry a figure of its own
    if (/^Netto uitkering/.test(line)) { if (gross === null && value) slip.lines.push({ name: "Netto uitkering", cents: value, type: "reimbursement" }); continue; }
    if (/^Netto bedragen/.test(line)) { section = "net"; continue; }
    if (!section || value === null) continue;
    const name = r.cells.filter((c) => c.x < 300 && !AMOUNT.test(c.text.split(" ")[0]) && c.text !== "€").map((c) => c.text).join(" ").slice(0, 80) || "Uitkering";
    if (section === "gross") {
      const end = /t\/m\s*(\d{2}-\d{2}-\d{4})/.exec(line)?.[1];
      if (end) {
        if (iso(end) > anyEnd) anyEnd = iso(end);
        if (!/vakantie/i.test(name) && iso(end) > uitkeringEnd) uitkeringEnd = iso(end);
      }
      slip.lines.push({ name, cents: value, type: "income" });
    } else if (section === "net") slip.lines.push({ name, cents: value, type: value < 0 ? "deduction" : "reimbursement" });
    else slip.lines.push({ name, cents: value, type: typeOf(name, value) });
  }
  slip.period = (uitkeringEnd || anyEnd || slip.payDate).slice(0, 7);
  if (!slip.period || net === null || !slip.lines.length) throw fail("payslipLayout");
  slip.payDate ||= uitkeringEnd || anyEnd;
  slip.net = net;
  slip.taxable = gross ?? 0;
  return slip;
}

/** An annual statement (jaaropgaaf): the year, the wage and the wage tax withheld, in whole euros; null for another document. */
export function parseAnnual(buf) {
  const rows = pdfLines(pdfItems(buf)).map((r) => ({ cells: r.cells, text: r.cells.map((c) => c.text).join(" ") }));
  const year = rows.map((r) => /^Jaaropgaa[fv]\S* (20\d\d)/i.exec(r.text)?.[1]).find(Boolean);
  if (!year) return null;
  const euros = /^\d{1,3}(\.\d{3})*$/;
  let wage = 0, tax = 0, found = 0;
  for (const r of rows) {
    if (/^(Totaal premies|Werkgevers)/.test(r.text)) break;
    const values = [];
    r.cells.forEach((c, i) => { if (c.text === "€" && euros.test(r.cells[i + 1]?.text ?? "")) values.push(Number(r.cells[i + 1].text.replaceAll(".", "")) * 100); });
    if (values.length >= 2) { wage += values[0]; tax += values[1]; found++; }
  }
  return found ? { employer: senderByTerm(compact(rows)), year, wage, tax } : null;
}

/** The figures that follow from the lines, and whether the lines add up to what was paid out. */
export function totalsOf(slip) {
  const of = (type) => slip.lines.filter((l) => l.type === type);
  const counted = slip.lines.filter((l) => l.type !== "info");
  const named = (re, list = slip.lines) => sum(list.filter((l) => re.test(l.name) && l.type !== "info"));
  return {
    ...slip,
    gross: sum(of("income")),
    taxWithheld: -sum(of("tax")),
    reimbursed: sum(of("reimbursement")),
    travel: sum(of("reimbursement").filter((l) => isTravel(l.name))),
    pension: -named(/PREMIE (OP|IPBW)|PENSIOEN/i),
    ikb: named(/IKB/i, of("income")),
    holidayPay: named(/VAKANTIE(GELD|TOESLAG|-?UITKERING)/i, of("income")),
    unmatched: slip.net - sum(counted),
  };
}

/** A payslip from the bytes of a PDF. Throws an error with a code for anything else. */
export function parsePayslip(buf) {
  const rows = pdfLines(pdfItems(buf));
  const all = compact(rows);
  if (all.includes("UITBETALINGTOTAAL") && /OMSCHRIJVING(PERMANENT|INCIDENTEEL)/.test(all)) return totalsOf(payrollSlip(rows));
  if (rows.some((r) => r.cells.some((c) => c.text.startsWith("Betaalspecificatie"))) && all.includes("TOTAALNETTO")) return totalsOf(paymentSpecification(rows, senderByTerm(all)));
  if (all.includes("SALARISSPECIFICATIE") && all.includes("PERIODENUMMER")) return totalsOf(specification(rows));
  throw fail(rows.length ? "payslipUnknown" : "payslipNoText");
}
