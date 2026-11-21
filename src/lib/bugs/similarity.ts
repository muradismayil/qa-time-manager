// Duplicate detection: Jaccard similarity of normalized word sets.

import { normalizeText } from "@/lib/checklist/normalize";

export const DUPLICATE_THRESHOLD = 0.6;

// Very common English words that carry no meaning for duplicate detection.
const STOP_WORDS = new Set(
  (
    "a an the and or but if then else of to in on at by for from with without into onto over under " +
    "is are was were be been being am do does did done has have had having can could should would will shall may might must " +
    "it its this that these those there here which who whom whose what when where why how " +
    "not no yes all any some each every more most other such only own same so than too very just " +
    "after before while during until again also as about above below up down out off once both few " +
    "i you he she we they me him her us them my your his our their"
  ).split(" "),
);

export function wordSet(text: string): Set<string> {
  return new Set(
    normalizeText(text)
      .split(" ")
      .filter((w) => w && !STOP_WORDS.has(w)),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

export type DuplicateCandidate = { id: string; number: number; summary: string; actual: string };
export type DuplicateMatch = { id: string; number: number; summary: string; score: number };

/** Reports whose summary + actual result are ≥ threshold similar (best first). */
export function findDuplicates(
  target: { summary: string; actual: string },
  others: DuplicateCandidate[],
  threshold = DUPLICATE_THRESHOLD,
): DuplicateMatch[] {
  const t = wordSet(`${target.summary} ${target.actual}`);
  if (t.size === 0) return [];
  return others
    .map((o) => ({
      id: o.id,
      number: o.number,
      summary: o.summary,
      score: jaccard(t, wordSet(`${o.summary} ${o.actual}`)),
    }))
    .filter((m) => m.score >= threshold)
    .sort((a, b) => b.score - a.score);
}
