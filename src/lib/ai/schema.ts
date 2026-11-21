import "server-only";
import { z } from "zod";
import { CATEGORIES, SEVERITIES } from "@/lib/checklist/constants";
import { normalizeText } from "@/lib/checklist/normalize";
import {
  EXPECTED_MAX,
  ITEM_TEXT_MAX,
  ITEM_TEXT_MIN,
} from "@/lib/checklist/validation";
import { MAX_ITEMS } from "./config";

/**
 * JSON schema sent to the providers (Gemini responseJsonSchema / Groq strict
 * json_schema). Strict-mode compatible: all properties required and
 * additionalProperties: false.
 */
export const GENERATED_ITEMS_JSON_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          expectedResult: { type: "string" },
          severity: { type: "string", enum: [...SEVERITIES] },
          category: { type: "string", enum: [...CATEGORIES] },
        },
        required: ["text", "expectedResult", "severity", "category"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

/** Server-side validation of a single generated item (source of truth). */
const itemSchema = z.object({
  text: z.string().trim().min(ITEM_TEXT_MIN).max(ITEM_TEXT_MAX),
  expectedResult: z.string().trim().min(1).max(EXPECTED_MAX),
  severity: z.enum(SEVERITIES),
  category: z.enum(CATEGORIES),
});

export type GeneratedItem = z.infer<typeof itemSchema>;

export class InvalidOutputError extends Error {
  constructor(reason: string) {
    super(`Invalid AI output: ${reason}`);
  }
}

/**
 * Parses provider output. Invalid items are dropped, duplicates removed,
 * result capped at MAX_ITEMS. Throws InvalidOutputError if nothing valid remains.
 */
export function parseGeneratedItems(raw: string): { items: GeneratedItem[]; dropped: number } {
  let data: unknown;
  try {
    // Tolerate accidental ```json fences.
    data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new InvalidOutputError("not JSON");
  }
  const list =
    typeof data === "object" && data !== null && Array.isArray((data as { items?: unknown }).items)
      ? ((data as { items: unknown[] }).items)
      : null;
  if (!list) throw new InvalidOutputError("missing items array");

  const seen = new Set<string>();
  const items: GeneratedItem[] = [];
  let dropped = 0;
  for (const candidate of list) {
    const r = itemSchema.safeParse(candidate);
    if (!r.success) {
      dropped++;
      continue;
    }
    const key = normalizeText(r.data.text);
    if (!key || seen.has(key)) {
      dropped++;
      continue;
    }
    seen.add(key);
    items.push(r.data);
  }
  if (items.length === 0) throw new InvalidOutputError("no valid items");
  if (items.length > MAX_ITEMS) dropped += items.length - MAX_ITEMS;
  return { items: items.slice(0, MAX_ITEMS), dropped };
}
