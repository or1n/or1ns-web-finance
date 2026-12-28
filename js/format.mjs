// Display formatting. Pure (no page needed).

/** Cents to money text. */
export const money = (cents, locale, currency = "EUR") => {
  const n = (Number(cents) || 0) / 100;
  try { return new Intl.NumberFormat(locale, { style: "currency", currency }).format(n); } catch { return n.toFixed(2) + " " + currency; }
};
export const day = (iso, locale) => (iso ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z")) : "");
export const monthName = (ym, locale) => new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z"));

/** "12,50" or "12.50" to cents; undefined when empty or not an amount. */
export function cents(text) {
  const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(String(text ?? "").trim());
  return m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0") || 0) : undefined;
}

/** The last four of an account number after its bank part: enough to tell own accounts apart. */
export const shortIban = (iban) => (iban && iban.length > 8 ? `${iban.slice(4, 8)} ${iban.slice(-4)}` : iban || "");
