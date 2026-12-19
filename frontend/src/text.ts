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
 * word (المتجر التجريبي -> مت). Latin names keep their capitals (Demo shop -> DS).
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
