export type Lang = "ar" | "en";

/**
 * Shop content is bilingual: the Arabic field is the one a shop is required to
 * fill in, the English one is optional. When a shop has not written the English
 * side, a reader in English mode still sees the Arabic content rather than a
 * blank line.
 */
export function pick(lang: Lang, ar: string | null | undefined, en?: string | null): string {
  const english = (en || "").trim();
  if (lang === "en" && english) return english;
  return (ar || "").trim();
}

/**
 * Two-letter mark for a shop or an account. Arabic names carry the definite
 * article on every word, so it is dropped to keep the meaningful letter of each
 * word (دكان -> دك). Latin names keep their capitals (Dokkan -> D).
 */
export function initials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  const stem = (word: string) => {
    const chars = Array.from(word);
    if (chars.length > 2 && chars[0] === "ا" && chars[1] === "ل") return chars.slice(2);
    return chars;
  };
  const first = (word: string) => stem(word)[0] ?? "";
  if (parts.length === 1) return stem(parts[0]).slice(0, 2).join("").toUpperCase();
  return (first(parts[0]) + first(parts[1])).toUpperCase();
}

/**
 * The delivery address as the buyer entered it, in reading order for the
 * language on screen. Empty parts are skipped, so an address without a floor or
 * an apartment reads as a sentence rather than a row of commas.
 */
export function addressLines(
  lang: Lang,
  order: {
    addr_governorate?: string;
    addr_city?: string;
    addr_area?: string;
    addr_street?: string;
    addr_building?: string;
    addr_floor?: string;
    addr_apartment?: string;
    addr_landmark?: string;
  },
): string[] {
  const v = (value?: string) => (value || "").trim();
  const label = (ar: string, en: string) => (lang === "en" ? en : ar);
  const lines: string[] = [];
  // A buyer in a district named after its city (المنصورة في الدقهلية) would
  // otherwise read the same word twice in one line.
  const seen = new Set<string>();
  const head = [v(order.addr_governorate), v(order.addr_city), v(order.addr_area)]
    .filter(Boolean)
    .filter((part) => {
      const key = part.replace(/\s+/g, " ").toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (head.length) lines.push(head.join(lang === "en" ? ", " : "، "));
  if (v(order.addr_street)) lines.push(v(order.addr_street));
  const detail: string[] = [];
  if (v(order.addr_building)) detail.push(`${label("عمارة", "Bldg")} ${v(order.addr_building)}`);
  if (v(order.addr_floor)) detail.push(`${label("دور", "Floor")} ${v(order.addr_floor)}`);
  if (v(order.addr_apartment)) detail.push(`${label("شقة", "Apt")} ${v(order.addr_apartment)}`);
  if (detail.length) lines.push(detail.join(" · "));
  if (v(order.addr_landmark)) lines.push(`${label("علامة مميزة", "Landmark")}: ${v(order.addr_landmark)}`);
  return lines;
}

/** The same address on one line, for a compact row. */
export function addressLine(lang: Lang, order: Parameters<typeof addressLines>[1]): string {
  return addressLines(lang, order).join(" · ");
}
