// The fixed categories in groups. `type` decides how an amount counts: spend (a credit here is a refund), income, or move (not spending).
// Each group has a tone (design/ui-tones.css) and each category an icon, so rows and bars can be told apart.
const G = (id, tone, list) => ({ id, tone, list: list.map(([cid, type, icon]) => ({ id: cid, type, icon, group: id, tone })) });
export const GROUPS = [
  G("income", 2, [["salary", "income", "💼"], ["government", "income", "🏛️"], ["benefits", "income", "🤝"], ["interest", "income", "📈"], ["otherIncome", "income", "💶"]]),
  G("living", 1, [["housing", "spend", "🏠"], ["utilities", "spend", "💡"], ["telecom", "spend", "📱"], ["insurance", "spend", "🛡️"], ["taxes", "spend", "🧾"]]),
  G("daily", 3, [["groceries", "spend", "🛒"], ["eatingOut", "spend", "🍽️"], ["personalCare", "spend", "🧴"], ["health", "spend", "💊"], ["children", "spend", "🧸"], ["pets", "spend", "🐾"]]),
  G("moving", 5, [["transport", "spend", "🚆"], ["car", "spend", "🚗"], ["fuel", "spend", "⛽"], ["travelClaim", "spend", "🧾"], ["travel", "spend", "✈️"]]),
  G("leisure", 4, [["entertainment", "spend", "🎬"], ["games", "spend", "🎮"], ["hobbies", "spend", "🎨"], ["subscriptions", "spend", "🔁"], ["sport", "spend", "🏋️"], ["education", "spend", "🎓"]]),
  G("things", 7, [["shopping", "spend", "🛍️"], ["onlineMarket", "spend", "📦"], ["electronics", "spend", "🔌"], ["clothing", "spend", "👕"], ["home", "spend", "🪴"], ["gifts", "spend", "🎁"]]),
  G("money", 6, [["cash", "spend", "💵"], ["fees", "spend", "🏦"], ["debt", "spend", "⏳"], ["savings", "move", "🐖"], ["investments", "move", "📊"], ["lent", "move", "🫱"], ["transfer", "move", "⇄"]]),
  G("other", 8, [["otherSpending", "spend", "🧩"], ["workClaim", "spend", "💼"], ["uncategorised", "spend", "❓"]]),
];
export const CATEGORIES = GROUPS.flatMap((g) => g.list);
export const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const categoryOf = (id) => BY_ID.get(id) ?? BY_ID.get("uncategorised");
export const typeOf = (id) => BY_ID.get(id)?.type ?? "spend";

/** Rabobank letter codes (appendix 1 of Rabobank's "Transaction type codes" document). */
export const CODES = ["ac", "ba", "bc", "bg", "bv", "cb", "db", "eb", "ei", "ec", "we", "wr", "fb", "ga", "gb", "id", "kh", "ma", "sb", "sp", "tb", "wb"];

/** expense, refund, income or transfer: what an amount with this category counts as. */
export function kindOf(category, amount) {
  const type = typeOf(category);
  if (type === "move") return "transfer";
  if (type === "income") return "income";
  return amount > 0 ? "refund" : "expense";
}
