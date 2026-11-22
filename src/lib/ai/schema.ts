import "server-only";
import { z } from "zod";
import {
  CATEGORIES,
  SEVERITIES,
  type CategoryValue,
  type ChecklistTypeValue,
  type SeverityValue,
} from "@/lib/checklist/constants";
import { STEP_MAX, STEPS_MAX, SUMMARY_MAX, TEXT_MAX } from "@/lib/bugs/validation";
import { firstStepFor, type BugPromptContext } from "./prompts";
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
/**
 * JSON schema per checklist type. Category = test design technique, so only
 * Functional items have it; GUI items have no category field at all.
 */
export function checklistItemsJsonSchema(type: ChecklistTypeValue) {
  const functional = type === "FUNCTIONAL";
  return {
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
            ...(functional ? { category: { type: "string", enum: [...CATEGORIES] } } : {}),
          },
          required: functional
            ? ["text", "expectedResult", "severity", "category"]
            : ["text", "expectedResult", "severity"],
          additionalProperties: false,
        },
      },
    },
    required: ["items"],
    additionalProperties: false,
  };
}

/** Server-side validation of a single generated item (source of truth). */
const baseItem = {
  text: z.string().trim().min(ITEM_TEXT_MIN).max(ITEM_TEXT_MAX),
  expectedResult: z.string().trim().min(1).max(EXPECTED_MAX),
  severity: z.enum(SEVERITIES),
};
const functionalItemSchema = z.object({ ...baseItem, category: z.enum(CATEGORIES) });
const guiItemSchema = z.object(baseItem); // extra keys (e.g. a stray category) are stripped

export type GeneratedItem = {
  text: string;
  expectedResult: string;
  severity: SeverityValue;
  /** Functional: one of the 4 techniques; GUI: always null. */
  category: CategoryValue | null;
};

export class InvalidOutputError extends Error {
  constructor(reason: string) {
    super(`Invalid AI output: ${reason}`);
  }
}

/**
 * Parses provider output. Invalid items are dropped, duplicates removed,
 * result capped at MAX_ITEMS. Throws InvalidOutputError if nothing valid remains.
 */
export function parseGeneratedItems(
  raw: string,
  type: ChecklistTypeValue,
): { items: GeneratedItem[]; dropped: number } {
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
    let item: GeneratedItem;
    if (type === "FUNCTIONAL") {
      const r = functionalItemSchema.safeParse(candidate);
      if (!r.success) {
        dropped++;
        continue;
      }
      item = r.data;
    } else {
      const r = guiItemSchema.safeParse(candidate);
      if (!r.success) {
        dropped++;
        continue;
      }
      item = { ...r.data, category: null };
    }
    const key = normalizeText(item.text);
    if (!key || seen.has(key)) {
      dropped++;
      continue;
    }
    seen.add(key);
    items.push(item);
  }
  if (items.length === 0) throw new InvalidOutputError("no valid items");
  if (items.length > MAX_ITEMS) dropped += items.length - MAX_ITEMS;
  return { items: items.slice(0, MAX_ITEMS), dropped };
}

// =====================================================================
// Bug report (Phase 6)
// =====================================================================

export const BUG_REPORT_JSON_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    preconditions: { type: "string" },
    steps: { type: "array", items: { type: "string" } },
    actualResult: { type: "string" },
    expectedResult: { type: "string" },
    additionalInfo: { type: "string" },
    suggestedSeverity: { type: "string", enum: [...SEVERITIES] },
    severityReason: { type: "string" },
  },
  required: [
    "summary",
    "preconditions",
    "steps",
    "actualResult",
    "expectedResult",
    "additionalInfo",
    "suggestedSeverity",
    "severityReason",
  ],
  additionalProperties: false,
} as const;

const bugSchema = z.object({
  summary: z.string().trim().min(1),
  preconditions: z.string().optional().default(""),
  steps: z.array(z.string()),
  actualResult: z.string().trim().min(1).max(TEXT_MAX),
  expectedResult: z.string().trim().min(1).max(TEXT_MAX),
  additionalInfo: z.string().optional().default(""),
  suggestedSeverity: z.enum(SEVERITIES),
  severityReason: z.string().optional().default(""),
});

export type GeneratedBugReport = {
  summary: string;
  preconditions: string | null;
  steps: string[];
  actual: string;
  expected: string;
  additionalInfo: string | null;
  suggestedSeverity: SeverityValue;
  severityReason: string;
};

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max).trimEnd() : s);

/**
 * Validates and normalizes AI output for a bug report:
 * one-line summary without trailing period (≤150), step numbering removed,
 * step 1 enforced to "Open the <project> …", empty optional fields → null.
 */
export function parseBugReport(
  raw: string,
  ctx: Pick<BugPromptContext, "projectName" | "projectType" | "appUrl">,
): GeneratedBugReport {
  let data: unknown;
  try {
    data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new InvalidOutputError("not JSON");
  }
  const r = bugSchema.safeParse(data);
  if (!r.success) throw new InvalidOutputError("bug report fields missing or invalid");

  const summary = clip(r.data.summary.replace(/\s+/g, " ").trim().replace(/[.\s]+$/, ""), SUMMARY_MAX);
  let steps = r.data.steps
    .map((s) => s.replace(/^\s*(?:step\s*)?(?:\d+[.)]|[-*•])\s*/i, "").trim())
    .filter(Boolean)
    .map((s) => clip(s, STEP_MAX));
  if (steps.length === 0) throw new InvalidOutputError("no steps");

  // Step 1 is always exactly "Open the <project> website: <url>" /
  // "Open the <project> application".
  const first = firstStepFor(ctx);
  const opensProject = steps[0].toLowerCase().startsWith(`open the ${ctx.projectName.toLowerCase()}`);
  if (opensProject) steps[0] = first;
  else steps = [first, ...steps];
  steps = steps.slice(0, STEPS_MAX);

  const optional = (s: string) => {
    const t = s.trim();
    return t && !/^(n\/a|none|-)$/i.test(t) ? clip(t, TEXT_MAX) : null;
  };

  return {
    summary,
    preconditions: optional(r.data.preconditions),
    steps,
    actual: r.data.actualResult.trim(),
    expected: r.data.expectedResult.trim(),
    additionalInfo: optional(r.data.additionalInfo),
    suggestedSeverity: r.data.suggestedSeverity,
    severityReason: clip(r.data.severityReason.trim(), 500),
  };
}
