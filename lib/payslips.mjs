// Stored payslips: read files or the inbox folder, preview, import without doubles, correct by hand, yearly totals.

import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { transaction } from "./db.mjs";
import { inside, parseCsv } from "./letters.mjs";
import { own } from "./own.mjs";
import { LINE_TYPES, parseAnnual, parsePayslip } from "./payslip-parse.mjs";

const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
const MAX_FOLDER = 1000;
export const MAX_FILES = 80, MAX_FILE = 4 * 1024 * 1024;
export const EDITABLE = ["gross", "taxable", "taxWithheld", "net", "ikb", "holidayPay", "pension", "reimbursed", "travel"];

/** The PDF files waiting in the folders of the inbox under the data folder. */
export async function inboxFiles(dir) {
  const out = [];
  const inbox = join(dir, "inbox");
  const subs = (await readdir(inbox, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const sub of ["", ...subs]) {
    const folder = join(inbox, sub);
    const names = await readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const f of names) {
      if (!f.isFile() || !/\.pdf$/i.test(f.name) || out.length >= MAX_FILES) continue;
      const path = join(folder, f.name);
      out.push({ name: f.name, data: (await stat(path)).size > MAX_FILE ? null : await readFile(path) });
    }
  }
  return out;
}

/** The PDFs of one folder of saved documents (index.csv with a file and a document_id per row); none for another folder.
 * Each keeps its id, so it is never taken twice. */
export async function folderFiles(root) {
  const index = await readFile(join(root, "index.csv"), "utf8").catch(() => null);
  if (index === null) return [];
  const [head, ...rows] = parseCsv(index);
  const file = head?.indexOf("file") ?? -1, doc = head?.indexOf("document_id") ?? -1;
  if (file < 0 || doc < 0) return [];
  const out = [];
  for (const r of rows.slice(0, MAX_FOLDER)) {
    const name = r[file], id = r[doc];
    if (!name || !id || !/\.pdf$/i.test(name)) continue;
    let path = inside(root, name), info = await stat(path).catch(() => null);
    if (!info) { path = inside(root, `documents/${name}`); info = await stat(path).catch(() => null); }
    if (!info) continue;
    out.push({ name: name.split("/").at(-1), id, data: info.size > MAX_FILE ? null : await readFile(path) });
  }
  return out;
}

/** The PDFs of every folder of saved documents under the data root. */
export async function documentFiles(base) {
  const out = [];
  const folders = (await readdir(base, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const name of folders) out.push(...await folderFiles(join(base, name)));
  return out.slice(0, MAX_FOLDER);
}

/** Files sent by the page, as { name, data: base64 }. */
export function uploaded(files) {
  if (!Array.isArray(files) || !files.length || files.length > MAX_FILES) throw fail(400, "Choose 1 to 80 PDF files", "payslipFiles");
  return files.map((f) => {
    if (typeof f?.name !== "string" || typeof f.data !== "string") throw fail(400, "Bad file", "payslipFiles");
    const data = Buffer.from(f.data, "base64");
    return { name: f.name.slice(0, 120), data: data.length > MAX_FILE ? null : data };
  });
}

const keyOf = (s) => [s.employer, s.period, s.gross, s.taxable, s.taxWithheld, s.net].join("|");

/** What an import would do, per file: new, already there, or why it cannot be read. */
export function read(db, files) {
  const known = db.prepare("SELECT 1 FROM payslip WHERE hash = ? OR key = ?"), month = db.prepare("SELECT 1 FROM payslip WHERE employer = ? AND period = ?");
  const seen = new Set();
  const stated = db.prepare("SELECT 1 FROM annual WHERE doc = ? OR (year = ? AND employer = ?)");
  return files.map(({ name, data, id }) => {
    if (!data) return { name, status: "error", code: "payslipTooBig" };
    let slip;
    const hash = createHash("sha256").update(data).digest("hex");
    try { slip = parsePayslip(data); }
    catch (e) {
      const code = e?.status === 400 && e.code ? e.code : "pdfDamaged";
      const annual = code === "payslipUnknown" ? parseAnnual(data) : null;
      if (!annual) return { name, status: "error", code };
      const doc = id ?? hash, twice = seen.has(`annual|${annual.year}`) || !!stated.get(doc, annual.year, annual.employer);
      seen.add(`annual|${annual.year}`);
      return { name, status: twice ? "duplicate" : "new", doc, annual };
    }
    // a document with an id is known by it: two equal periodic payments stay two payments
    const key = id ? `doc:${id}` : keyOf(slip);
    const twice = seen.has(key) || !!known.get(hash, key);
    seen.add(key);
    return { name, status: twice ? "duplicate" : "new", sameMonth: !twice && !!month.get(slip.employer, slip.period), hash, key, slip };
  });
}

const shown = ({ hash: _h, key: _k, ...item }) => item;
/** From a folder of documents, those that are no payslip are only counted. */
export function preview(db, files) {
  const all = read(db, files);
  const items = all.filter((i) => !(files.some((f) => f.id) && i.code === "payslipUnknown"));
  return { other: all.length - items.length, items: items.map(shown) };
}

export function commit(db, files) {
  const items = read(db, files);
  const cols = EDITABLE.join(", "), marks = Array(9 + EDITABLE.length).fill("?").join(", ");   // column names fixed in this file
  const add = db.prepare(`INSERT INTO payslip(hash, key, employer, period, payDate, ${cols}, unmatched, cum, lines, at) VALUES (${marks})`);
  const state = db.prepare("INSERT OR IGNORE INTO annual(doc, year, employer, wage, tax) VALUES (?, ?, ?, ?, ?)");
  let added = 0;
  transaction(db, () => {
    for (const i of items) {
      if (i.status !== "new") continue;
      if (i.annual) { added += Number(state.run(i.doc, i.annual.year, i.annual.employer, i.annual.wage, i.annual.tax).changes); continue; }
      const s = i.slip;
      add.run(i.hash, i.key, s.employer, s.period, s.payDate, ...EDITABLE.map((f) => s[f]), s.unmatched, JSON.stringify(s.cum), JSON.stringify(s.lines), new Date().toISOString());
      added++;
    }
  });
  return { added, skipped: items.filter((i) => i.status === "duplicate").length, failed: items.filter((i) => i.status === "error" && !(files.some((f) => f.id) && i.code === "payslipUnknown")).length };
}

const COLS = EDITABLE.join(", ");
const rows = (db, cols = COLS) => db.prepare(`SELECT id, employer, period, payDate, ${cols}, unmatched, edited, cum, lines FROM payslip ORDER BY period DESC, payDate DESC, id DESC`).all()
  .map((r) => ({ ...r, cum: JSON.parse(String(r.cum)), lines: JSON.parse(String(r.lines)) }));

/** Per year and employer: the sum of the payslips, and the running totals printed on the last one. */
export function yearTotals(slips, statements = []) {
  const by = new Map();
  const empty = (year, employer) => ({ year, employer, slips: 0, months: new Set(), gross: 0, taxable: 0, taxWithheld: 0, net: 0, pension: 0, travel: 0, printedTaxable: null, printedTax: null });
  for (const s of [...slips].sort((a, b) => a.period.localeCompare(b.period) || a.payDate.localeCompare(b.payDate))) {
    const year = s.period.slice(0, 4), k = `${year}|${s.employer}`;
    const t = by.get(k) ?? empty(year, s.employer);
    t.slips++;
    t.months.add(s.period);
    for (const f of ["gross", "taxable", "taxWithheld", "net", "pension", "travel"]) t[f] += s[f];
    // a later slip of the same month (a back payment) replaces the running totals
    if (s.cum?.taxable !== undefined && (t.printedTaxable === null || s.cum.taxable >= t.printedTaxable)) { t.printedTaxable = s.cum.taxable; t.printedTax = s.cum.tax ?? t.printedTax; }
    by.set(k, t);
  }
  // an annual statement is the authority for its year
  for (const a of statements) {
    const k = `${a.year}|${a.employer}`, t = by.get(k) ?? empty(a.year, a.employer);
    Object.assign(t, { printedTaxable: a.wage, printedTax: a.tax, statement: a.id });
    by.set(k, t);
  }
  const noStatement = (t) => t.statement === undefined && own.noYearStatement.some((x) => Number(t.year) >= x.from && x.re.test(t.employer.toLowerCase()));
  return [...by.values()].map((t) => ({ ...t, months: t.months.size, ...(noStatement(t) ? { noStatement: true, printedTaxable: null, printedTax: null } : {}) })).sort((a, b) => b.year.localeCompare(a.year) || a.employer.localeCompare(b.employer));
}

const DAY = 86400000;
const near = (a, b) => (Date.parse(a) - Date.parse(b)) / DAY;

/** The day each net amount arrived in the bank: the exact amount around the pay date, each payment for one slip. */
export function matchBank(slips, txs) {
  const used = new Set(), found = new Map();
  for (const s of [...slips].sort((a, b) => a.payDate.localeCompare(b.payDate) || a.id - b.id)) {
    if (s.net <= 0 || !s.payDate) continue;
    const hits = txs.filter((x) => !used.has(x.id) && x.amount === s.net && near(x.date, s.payDate) >= -7 && near(x.date, s.payDate) <= 12)
      .sort((a, b) => Math.abs(near(a.date, s.payDate)) - Math.abs(near(b.date, s.payDate)));
    if (hits.length) { used.add(hits[0].id); found.set(s.id, hits[0].date); }
  }
  return slips.map((s) => ({ ...s, bankDate: found.get(s.id) ?? "" }));
}

export function list(db) {
  const items = matchBank(rows(db), db.prepare("SELECT id, date, amount FROM tx WHERE amount > 0").all());
  return { items, years: yearTotals(items, db.prepare("SELECT id, year, employer, wage, tax FROM annual ORDER BY year").all()) };
}

/** A payment with no document to read, such as a yearly correction, added by hand. */
export function addByHand(db, { employer, period, gross, taxWithheld, net }) {
  const name = String(employer ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name || !/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(String(period))) throw fail(400, "Bad value", "badValue");
  if (![gross, taxWithheld, net].every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 1e10)) throw fail(400, "Bad value", "badValue");
  // the key holds the figures, so the same payment is not added twice
  const key = `hand:${period}:${name.toLowerCase()}:${gross}:${net}`;
  const figures = { gross, taxable: gross, taxWithheld, net };
  const cols = EDITABLE.join(", "), marks = Array(9 + EDITABLE.length).fill("?").join(", ");   // column names fixed in this file
  const done = db.prepare(`INSERT OR IGNORE INTO payslip(hash, key, employer, period, payDate, ${cols}, unmatched, cum, lines, at) VALUES (${marks})`)
    .run(key, key, name, String(period), "", ...EDITABLE.map((f) => figures[f] ?? 0), 0, "{}", "[]", new Date().toISOString());
  if (!done.changes) throw fail(409, "That payment is already there", "badValue");
  return { ok: true };
}

/** A correction of an annual statement by hand. */
export function updateAnnual(db, { id, wage, tax }) {
  if (![wage, tax].every((v) => Number.isSafeInteger(v) && v >= 0 && v <= 1e11)) throw fail(400, "Bad value", "badValue");
  if (!db.prepare("UPDATE annual SET wage = ?, tax = ? WHERE id = ?").run(wage, tax, id).changes) throw fail(404, "No such statement");
  return { ok: true };
}

/** A correction by hand: any of the figures, the month, and what each line is. */
export function update(db, { id, fields, types }) {
  const row = db.prepare("SELECT lines FROM payslip WHERE id = ?").get(id);
  if (!row) throw fail(404, "No such payslip");
  const set = [], values = [];
  for (const [name, value] of Object.entries(fields ?? {})) {
    if (name === "period") { if (!/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(String(value))) throw fail(400, "Bad month", "badValue"); }
    else if (!EDITABLE.includes(name) || !Number.isSafeInteger(value) || Math.abs(value) > 1e10) throw fail(400, "Bad value", "badValue");
    set.push(`${name} = ?`); values.push(value);
  }
  if (Array.isArray(types)) {
    const lines = JSON.parse(String(row.lines));
    if (types.length !== lines.length || !types.every((t) => LINE_TYPES.includes(t))) throw fail(400, "Bad line type", "badValue");
    set.push("lines = ?"); values.push(JSON.stringify(lines.map((l, i) => ({ ...l, type: types[i] }))));
  }
  const cols = set.join(", ");   // each part is a fixed column name with a ? value
  if (set.length) db.prepare(`UPDATE payslip SET ${cols}, edited = 1 WHERE id = ?`).run(...values, id);
  return { ok: true };
}

export function remove(db, id) {
  return { removed: Number(db.prepare("DELETE FROM payslip WHERE id = ?").run(id).changes) };
}
