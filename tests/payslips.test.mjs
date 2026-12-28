// Payslips: both layouts read from made-up PDFs, no doubles on a second import, correction by hand, fuel per month.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { deflateSync } from "node:zlib";
import { createStore } from "../lib/db.mjs";
import * as fuel from "../lib/fuel.mjs";
import { commit as importCsv, upgrade } from "../lib/importer.mjs";
import { demoCsv } from "../lib/demo.mjs";
import { parsePayslip } from "../lib/payslip-parse.mjs";
import * as ps from "../lib/payslips.mjs";

/** A one page PDF with text at the given places; identity: glyph numbers without a Unicode map. */
function pdf(rows, { identity = false } = {}) {
  const word = (s) => (identity ? `<${[...s].map((c) => (c.charCodeAt(0) - 29).toString(16).padStart(4, "0")).join("")}>` : `(${s.replace(/[\\()]/g, "\\$&")})`);
  const content = deflateSync(Buffer.from(rows.map(([x, y, s]) => `BT /F1 7 Tf 1 0 0 1 ${x} ${y} Tm ${word(s)} Tj ET`).join("\n"), "latin1"));
  const font = identity ? "<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [ << /DW 500 >> ] >>"
    : `<< /Type /Font /Subtype /TrueType /Encoding /WinAnsiEncoding /FirstChar 32 /Widths [${Array(95).fill(500).join(" ")}] >>`;
  return Buffer.concat([Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Page /Contents 2 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n3 0 obj\n${font}\nendobj\n2 0 obj\n<< /Length ${content.length} /Filter /FlateDecode >>\nstream\n`), content, Buffer.from("\nendstream\nendobj\n")]);
}

// amounts stand right aligned in three columns
const at = (end, y, s) => [end - s.length * 3.5, y, s];
const line = (y, name, norm, paid) => [[42, y, "01-03-2099"], [92, y, "31-03-2099"], [143, y, name], ...(norm ? [at(468, y, norm)] : []), ...(paid ? [at(568, y, paid)] : [])];
const payer = (net = "1.900,00") => pdf([
  [39, 800, "Voorbeeld Organisatie"], [369, 800, "Standdatum: 11-03-2099"],
  [42, 760, "CUMULATIEVEN"], [42, 750, "LOON IN GELD"], at(212, 750, "3.000,00"), [220, 750, "GRONDSLAG UNIFORM LOONBEGRIP"], at(390, 750, "2.800,00"), [398, 750, "LOONHEFFING"], at(568, 750, "-500,00"),
  [143, 700, "OMSCHRIJVING PERMANENT"],
  ...line(690, "SALARIS", "3.000,00", "3.000,00"),
  ...line(680, "PREMIE OP/NP", "-200,00", "-200,00"),
  ...line(670, "GRONDSLAG UNIFORM LOONBEGRIP", "2.800,00"),
  ...line(660, "LOONHEFFING", "-1.000,00", "-1.000,00"),
  ...line(650, "TEGEMOETK DAGELIJKS REIZEN", "", "100,00"),
  [42, 600, "UITBETALING TOTAAL"], at(568, 600, net),
]);
const specification = () => pdf([
  [230, 800, "SALARISSPECIFICATIE"], [59, 780, "Afzender:"], [59, 770, "Stichting Voorbeeld"], [403, 760, "Periodenummer"], [531, 760, "4"], [403, 750, "Tabeldatum"], [500, 750, "30-04-2099"],
  [240, 700, "OVERZICHT DEZE PERIODE"],
  [59, 690, "Brutoloon"], at(558, 690, "500,00"),
  [59, 680, "Heffingsloon/subtotaal"], at(558, 680, "500,00"),
  [59, 670, "Inhouding Loonheffing"], at(558, 670, "-50,00"),
  [59, 660, "Netto loon"], at(558, 660, "450,00"),
  [72, 500, "TOTALEN T/M DEZE PERIODE"], [65, 490, "Heffingsloon"], at(230, 490, "900,00"),
], { identity: true });

const dir = mkdtempSync(join(tmpdir(), "finance-pay-"));
const store = createStore(dir, upgrade);
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

test("the payroll layout", () => {
  const s = parsePayslip(payer());
  assert.equal(s.period, "2099-03");
  assert.equal(s.payDate, "2099-03-11");
  assert.deepEqual([s.gross, s.taxable, s.taxWithheld, s.net, s.pension, s.travel, s.reimbursed, s.unmatched], [300000, 280000, 100000, 190000, 20000, 10000, 10000, 0]);
  assert.equal(s.lines.find((l) => /REIZEN/.test(l.name)).type, "reimbursement");
  assert.deepEqual(s.cum, { wageInMoney: 300000, taxable: 280000, tax: 50000 });
});

test("the salary specification layout, also without a Unicode map", () => {
  const s = parsePayslip(specification());
  assert.equal(s.period, "2099-04");
  assert.equal(s.employer, "Stichting Voorbeeld");
  assert.deepEqual([s.gross, s.taxable, s.taxWithheld, s.net, s.unmatched, s.cum.taxable], [50000, 50000, 5000, 45000, 0, 90000]);
});

test("files that cannot be read say why", () => {
  const code = (b) => ps.read(store.db("main"), [{ name: "x.pdf", data: b }])[0].code;
  assert.equal(code(Buffer.from("hello")), "notPdf");
  assert.equal(code(pdf([[40, 700, "A letter"]])), "payslipUnknown");
  assert.equal(code(pdf([])), "payslipNoText");
  assert.equal(code(Buffer.from("%PDF-1.4 /Encrypt")), "pdfEncrypted");
  assert.equal(code(null), "payslipTooBig");
});

test("inbox, preview, import once, correct, delete", async () => {
  const db = store.db("main");
  mkdirSync(join(dir, "inbox", "payslips"), { recursive: true });
  writeFileSync(join(dir, "inbox", "payslips", "a.pdf"), payer());
  writeFileSync(join(dir, "inbox", "payslips", "b.pdf"), payer());   // the same slip twice
  const files = await ps.inboxFiles(dir);
  assert.deepEqual(ps.preview(db, files).items.map((i) => i.status), ["new", "duplicate"]);
  assert.equal(ps.list(db).items.length, 0);
  assert.deepEqual(ps.commit(db, files), { added: 1, skipped: 1, failed: 0 });
  const [slip] = ps.list(db).items;
  ps.update(db, { id: slip.id, fields: { taxable: 281000 }, types: slip.lines.map((l) => l.type) });
  assert.deepEqual(ps.commit(db, files), { added: 0, skipped: 2, failed: 0 });
  const { items, years } = ps.list(db);
  assert.equal(items[0].edited, 1);
  assert.deepEqual([years[0].year, years[0].taxable, years[0].taxWithheld, years[0].printedTaxable], ["2099", 281000, 100000, 280000]);
  assert.throws(() => ps.update(db, { id: slip.id, fields: { employer: 1 } }));
  assert.throws(() => ps.update(db, { id: slip.id, fields: { net: 1.5 } }));
  assert.equal(ps.remove(db, slip.id).removed, 1);
});

test("fuel per month follows the category and the owner's marks", () => {
  const db = store.db("fuel");
  importCsv(db, demoCsv());
  const t = db.prepare("SELECT id, date FROM tx WHERE amount < 0 AND kind = 'expense' AND category <> 'fuel' ORDER BY date LIMIT 1").get();
  const m = String(t.date).slice(0, 7);
  const spent = () => fuel.months(db).items.find((x) => x.month === m)?.fuel ?? 0;
  const before = spent();
  fuel.mark(db, { id: t.id, on: true });
  assert.ok(spent() > before);
  assert.ok(fuel.month(db, { month: m }).items.some((r) => r.id === t.id && r.fuel));
  fuel.mark(db, { id: t.id, on: false });
  assert.equal(spent(), before);
  assert.throws(() => fuel.month(db, { month: "x" }));
});

const benefitSlip = () => pdf([
  [390, 800, "Betaalspecificatie"], [390, 780, "Datum"], [390, 770, "20 mei 2099"], [55, 740, "Netto te ontvangen uitkering"],
  [60, 700, "Wet"], [145, 700, "Soort"], [317, 700, "Periode"], [487, 700, "Bedrag"], [528, 700, "Tarief"],
  [60, 690, "Regeling"], [145, 690, "Uitkering"], [317, 690, "01-05-2099 t/m 31-05-2099"], at(521, 690, "1.000,00"), [528, 690, "NT"],
  [60, 680, "Totaal bruto"], at(518, 680, "1.000,00"),
  [60, 670, "Loonheffing normaal tarief"], at(527, 670, "100,00 -"),
  [60, 660, "Netto uitkering"], at(518, 660, "900,00"),
  [60, 650, "Totaal netto"], at(518, 650, "900,00"),
  [60, 600, "Het netto bedrag wordt rond 25 mei 2099 bijgeschreven"],
]);
const annual = () => pdf([[245, 800, "Jaaropgaaf 2099"], [47, 700, "Regeling"], [154, 700, "\x80"], [179, 700, "12.000"], [214, 700, "\x80"], [244, 700, "1.200"]]);

test("a payment specification and an annual statement are read, taken once by document id, and matched to the bank", () => {
  const s = parsePayslip(benefitSlip());
  assert.deepEqual([s.employer, s.period, s.payDate, s.gross, s.taxWithheld, s.net, s.unmatched], ["Uitkering", "2099-05", "2099-05-25", 100000, 10000, 90000, 0]);
  const db = store.db("documents");
  const files = [{ name: "a.pdf", id: "d1", data: benefitSlip() }, { name: "b.pdf", id: "d2", data: annual() }];
  assert.deepEqual(ps.preview(db, files).items.map((i) => i.status), ["new", "new"]);
  assert.equal(ps.commit(db, files).added, 2);
  assert.equal(ps.commit(db, files).added, 0);
  const got = ps.list(db);
  assert.deepEqual([got.years[0].printedTaxable, got.years[0].printedTax], [1200000, 120000]);
  ps.updateAnnual(db, { id: got.years[0].statement, wage: 1300000, tax: 130000 });
  assert.equal(ps.list(db).years[0].printedTaxable, 1300000);
  assert.deepEqual(ps.matchBank(got.items, [{ id: 1, date: "2099-05-26", amount: 90000 }]).map((i) => i.bankDate), ["2099-05-26"]);
});

test("only folders with a file and a document id are read as saved documents", async () => {
  const base = join(dir, "saved");
  for (const name of ["a", "b"]) mkdirSync(join(base, name), { recursive: true });
  writeFileSync(join(base, "a", "x.pdf"), benefitSlip());
  writeFileSync(join(base, "a", "index.csv"), "file,document_id\nx.pdf,d9\n");
  writeFileSync(join(base, "b", "index.csv"), "file,message_id\nx.pdf,m1\n");
  assert.deepEqual((await ps.documentFiles(base)).map((f) => f.id), ["d9"]);
});
