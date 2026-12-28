// What is your own: your employer and a few extra words. None of it is in the code; it is read once at start from
// rules.json in the Finance data folder. Every part may be left out.
//   { "employer": { "name": "Shown in the page", "match": "pattern on the payer's name (lower case)", "claimWords": "extra|words" },
//     "benefitWords": "more|words|for|benefits", "senders": [["word on a statement", "Name"]],
//     "merchants": [["category", "words in the name"]], "renameTables": { "old_table": "new_table" },
//     "ownGoalWords": "words|of money you collect or set aside for a goal of your own: never suggested as a payback",
//     "employerPays": ["category or category/sub your employer pays: nothing is set aside"],
//     "keepOnHand": ["category or category/sub whose full payment plus one month is kept on hand"],
//     "noYearStatement": [{ "employer": "pattern on the name on the payslip (lower case)", "from": 2030 }] }
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function makeOwn(raw = {}) {
  const e = raw.employer ?? {};
  return {
    employerName: String(e.name ?? ""),
    employerRe: e.match ? new RegExp(e.match) : null,
    claimWords: String(e.claimWords ?? ""),
    benefitRe: new RegExp(`\\b(${["uitkering|aow|pensioen", raw.benefitWords].filter(Boolean).join("|")})\\b`),
    municipalRe: raw.municipalWords ? new RegExp(raw.municipalWords) : null,   // your local tax collector
    senders: raw.senders ?? [],
    merchants: (raw.merchants ?? []).map(([category, word]) => ({ category, word })),
    renameTables: raw.renameTables ?? {},
    goalRe: raw.ownGoalWords ? new RegExp(`\\b(${raw.ownGoalWords})\\b`) : null,
    employerPays: (raw.employerPays ?? []).map(String),
    keepOnHand: (raw.keepOnHand ?? ["insurance/health", "insurance/ownRisk", "insurance/car", "car"]).map(String),
    noYearStatement: (raw.noYearStatement ?? []).map((x) => ({ re: new RegExp(x.employer), from: Number(x.from) || 0 })),
  };
}

export let own = makeOwn();
export function useOwn(next) { own = next; }

/** A missing file means the defaults; a broken one is an error, never a silent fallback. */
export function loadOwn(dir) {
  let text;
  try { text = readFileSync(join(dir, "rules.json"), "utf8"); } catch (e) {
    if (e?.code === "ENOENT") return makeOwn();
    throw e;
  }
  return makeOwn(JSON.parse(text.replace(/^\uFEFF/, "")));
}
