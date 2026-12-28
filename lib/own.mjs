// What is your own: your employer and a few extra words. None of it is in the code; it is read once at start from
// rules.json in the Finance data folder. Every part may be left out.
//   { "employer": { "name": "Shown in the page", "match": "pattern on the payer's name (lower case)", "claimWords": "extra|words" },
//     "benefitWords": "more|words|for|benefits", "senders": [["word on a statement", "Name"]],
//     "merchants": [["category", "words in the name"]], "renameTables": { "old_table": "new_table" } }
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
