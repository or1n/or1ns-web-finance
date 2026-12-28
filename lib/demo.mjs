// The made-up example profile: a synthetic Rabobank export (invented accounts, shops as public chains) run through the real import.
const HEADER = ["IBAN/BBAN", "Munt", "BIC", "Volgnr", "Datum", "Rentedatum", "Bedrag", "Saldo na trn", "Tegenrekening IBAN/BBAN", "Naam tegenpartij", "Naam uiteindelijke partij", "Naam initiërende partij", "BIC tegenpartij", "Code", "Batch ID", "Transactiereferentie", "Machtigingskenmerk", "Incassant ID", "Betalingskenmerk", "Omschrijving-1", "Omschrijving-2", "Omschrijving-3", "Reden retour", "Oorspr bedrag", "Oorspr munt", "Koers"];
export const DEMO_CURRENT = "NL00TEST0000000001", DEMO_SAVINGS = "NL00TEST0000000002";

const money = (c) => (c < 0 ? "-" : "+") + Math.trunc(Math.abs(c) / 100) + "," + String(Math.abs(c) % 100).padStart(2, "0");
const quote = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';

/** One CSV line set from plain objects { account, date, amount, code, name, counter, text, mandate }. */
export function toCsv(list) {
  const seq = new Map(), balance = new Map();
  const lines = [HEADER.map(quote).join(",")];
  for (const t of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
    const n = (seq.get(t.account) || 0) + 1, b = (balance.get(t.account) ?? 250000) + t.amount;
    seq.set(t.account, n); balance.set(t.account, b);
    const row = [t.account, "EUR", "TESTNL2U", String(t.seq || n).padStart(18, "0"), t.date, t.date, money(t.amount), money(b), t.counter || "", t.name || "", "", "", "", t.code, "", "", t.mandate || "", "", "", t.text || "", "", "", "", "", "", ""];
    lines.push(row.map(quote).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/** Six months ending at `end` (a date): the same input always gives the same file. */
export function demoRows(end = new Date("2026-06-28T00:00:00Z")) {
  const out = [];
  const add = (month, day, amount, code, name, extra = {}) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - month, day)).toISOString().slice(0, 10);
    out.push({ account: DEMO_CURRENT, date, amount, code, name, ...extra });
  };
  for (let m = 5; m >= 0; m--) {
    add(m, 24, 285000, "sb", "Voorbeeld Werkgever", { text: "Salaris" });
    add(m, 1, -97500, "ei", "Voorbeeld Woningstichting", { mandate: "TEST-HUUR", text: "Huur" });
    add(m, 3, -14500 - (m % 3) * 350, "ei", "Vattenfall", { mandate: "TEST-ENERGIE", text: "Voorschot energie" });
    add(m, 5, -13825, "ei", "Voorbeeld Zorgverzekering", { mandate: "TEST-ZORG", text: "Zorgpremie" });
    add(m, 8, -2450, "ei", "Odido", { mandate: "TEST-MOBIEL", text: "Abonnement" });
    add(m, 12, -1399, "ei", "Netflix", { mandate: "TEST-NETFLIX", text: "Abonnement" });
    add(m, 15, -1199, "ei", "Spotify", { mandate: "TEST-SPOTIFY", text: "Premium" });
    add(m, 25, -25000, "tb", "J. Voorbeeld", { counter: DEMO_SAVINGS, text: "Sparen" });
    out.push({ account: DEMO_SAVINGS, date: out.at(-1).date, amount: 25000, code: "tb", name: "J. Voorbeeld", counter: DEMO_CURRENT, text: "Sparen" });
    for (let w = 0; w < 4; w++) {
      add(m, 2 + w * 7, -3200 - ((m * 7 + w * 13) % 30) * 110, "bc", `Albert Heijn ${1000 + w}`, { text: "Betaalautomaat" });
      add(m, 6 + w * 7, -1850 - ((m * 5 + w * 11) % 20) * 90, "bc", "Jumbo Voorbeeldstad", { text: "Betaalautomaat" });
    }
    add(m, 10, -4200 - m * 170, "bc", "Shell Voorbeeldweg", { text: "Tanken" });
    add(m, 18, -2275 - m * 90, "bc", "Restaurant De Fictie", { text: "Betaalautomaat" });
    add(m, 20, -3499, "id", "bol.com", { text: "Bestelling" });
    if (m % 2 === 0) add(m, 14, -5000, "ga", "", { text: "Geldautomaat Voorbeeldstad" });
    if (m % 3 === 1) add(m, 22, 3499, "cb", "bol.com", { text: "Retour bestelling" });
    add(m, 16, -1500 - m * 25, "bc", "Winkeltje Zonder Naam", { text: "Betaalautomaat" });
  }
  add(1, 27, -2500, "bg", "M. Onbekend", { counter: "NL00TEST0000000099", text: "Etentje" });
  return out;
}
export const demoCsv = () => Buffer.from(toCsv(demoRows()), "utf8");

/**
 * A second job with claims that repay work expenses: one exact, one that is two expenses together, one with two
 * equal candidates and one with none. Its own sequence numbers, so it can be added to an example profile made earlier.
 */
export function demoEmployerRows(end = new Date("2026-06-28T00:00:00Z")) {
  const out = [];
  const add = (month, day, amount, code, name, text) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - month, day)).toISOString().slice(0, 10);
    out.push({ account: DEMO_CURRENT, date, amount, code, name, text, seq: 900001 + out.length });
  };
  for (let m = 5; m >= 0; m--) add(m, 23, 45000, "sb", "Voorbeeld Organisatie", "Salaris bijbaan");
  add(3, 18, 61315, "cb", "Voorbeeld Organisatie", "Declaratie");
  add(2, 6, -4735, "bc", "NS Voorbeeldstation", "Treinkaartje dienstreis");
  add(2, 19, 4735, "cb", "Voorbeeld Organisatie", "Declaratie");
  add(1, 4, -2647, "bc", "Kantoorwinkel Fictie", "Toetsenbord");
  add(1, 9, -1894, "bc", "Parkeren Voorbeeldkantoor", "Parkeren");
  add(1, 21, 4541, "cb", "Voorbeeld Organisatie", "Declaratie");
  add(0, 3, -1295, "bc", "Lunchroom Fictie", "Lunch dienstreis");
  add(0, 8, -1295, "bc", "Lunchroom Fictie", "Lunch dienstreis");
  add(0, 17, 1295, "cb", "Voorbeeld Organisatie", "Declaratie");
  return out;
}
export const demoEmployerCsv = () => Buffer.from(toCsv(demoEmployerRows()), "utf8");

/**
 * Costs that come back now and then: the garage, road and municipal tax, parking, the pharmacy and a bill for the deductible.
 * Its own sequence numbers, so it can be added to an example profile made earlier.
 */
export function demoCostRows(end = new Date("2026-06-28T00:00:00Z")) {
  const out = [];
  const add = (month, day, amount, code, name, text) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - month, day)).toISOString().slice(0, 10);
    out.push({ account: DEMO_CURRENT, date, amount, code, name, text, seq: 950001 + out.length });
  };
  add(4, 12, -31850, "bc", "Autobedrijf Fictie", "Onderhoud en APK");
  add(1, 8, -14900, "bc", "Autobedrijf Fictie", "Reparatie remmen");
  for (let m = 5; m >= 0; m--) add(m, 27, -4400, "ei", "Belastingdienst", "Motorrijtuigenbelasting");
  add(2, 28, -41200, "bg", "Gemeente Voorbeeldstad", "Aanslag gemeentebelasting");
  add(5, 11, -650, "bc", "Parkeren Voorbeeldstad", "Parkeren");
  add(2, 13, -820, "bc", "Parkeren Voorbeeldstad", "Parkeren");
  add(3, 9, -1875, "bc", "Apotheek Fictie", "Betaalautomaat");
  add(1, 15, -8400, "ei", "Voorbeeld Zorgverzekering", "Nota eigen risico");
  return out;
}
export const demoCostCsv = () => Buffer.from(toCsv(demoCostRows()), "utf8");
