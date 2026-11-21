/**
 * Normalizes text for "almost the same" comparisons:
 * case-, punctuation- and whitespace-insensitive.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
