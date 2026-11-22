import "server-only";
import { AI_UNAVAILABLE_MESSAGE, RETRY_DELAY_MS } from "./config";
import {
  buildBugReportPrompt,
  buildChecklistPrompt,
  type BugPromptContext,
  type Prompt,
  type PromptContext,
} from "./prompts";
import {
  AiError,
  callGemini,
  callGroq,
  type OutputSchema,
  type ProviderCall,
  type ProviderName,
} from "./providers";
import {
  BUG_REPORT_JSON_SCHEMA,
  checklistItemsJsonSchema,
  InvalidOutputError,
  parseBugReport,
  parseGeneratedItems,
  type GeneratedBugReport,
  type GeneratedItem,
} from "./schema";
import type { ChecklistTypeValue } from "@/lib/checklist/constants";

export class AiUnavailableError extends Error {
  constructor() {
    super(AI_UNAVAILABLE_MESSAGE);
  }
}

export type Providers = { gemini: ProviderCall; groq: ProviderCall };
const DEFAULT_PROVIDERS: Providers = { gemini: callGemini, groq: callGroq };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function describe(e: unknown): string {
  return e instanceof AiError ? e.message : e instanceof Error ? e.name : "unknown error";
}

/**
 * Shared provider flow for every AI feature:
 * Gemini → (retryable error: one retry after 1 s) → Groq on ANY remaining
 * Gemini failure → AiUnavailableError only if Groq fails too.
 * `parse` validates the raw JSON; InvalidOutputError counts as retryable.
 */
export async function generateWithFallback<T>(
  prompt: Prompt,
  output: OutputSchema,
  parse: (raw: string) => T,
  providers: Providers = DEFAULT_PROVIDERS,
): Promise<{ provider: ProviderName; result: T }> {
  const attempt = async (provider: ProviderName, call: ProviderCall): Promise<T> => {
    const raw = await call(prompt, output);
    try {
      return parse(raw);
    } catch (e) {
      if (e instanceof InvalidOutputError) throw new AiError(provider, e.message, true);
      throw e;
    }
  };

  try {
    return { provider: "Gemini", result: await attempt("Gemini", providers.gemini) };
  } catch (first) {
    console.warn(`[ai] ${output.name}: attempt 1 failed: ${describe(first)}`);
    if (first instanceof AiError && first.retryable) {
      await sleep(RETRY_DELAY_MS);
      try {
        return { provider: "Gemini", result: await attempt("Gemini", providers.gemini) };
      } catch (second) {
        console.warn(`[ai] ${output.name}: Gemini retry failed: ${describe(second)}`);
      }
    }
  }

  try {
    console.warn(`[ai] ${output.name}: falling back to Groq`);
    return { provider: "Groq", result: await attempt("Groq", providers.groq) };
  } catch (e) {
    console.error(`[ai] ${output.name}: Groq failed: ${describe(e)}`);
    throw new AiUnavailableError();
  }
}

/** Phase 4: checklist items from a description. */
export async function generateChecklistItems(
  type: ChecklistTypeValue,
  ctx: PromptContext,
  providers: Providers = DEFAULT_PROVIDERS,
): Promise<{ provider: ProviderName; items: GeneratedItem[] }> {
  const { provider, result } = await generateWithFallback(
    buildChecklistPrompt(type, ctx),
    { name: "checklist_items", schema: checklistItemsJsonSchema(type) },
    (raw) => {
      const { items, dropped } = parseGeneratedItems(raw, type);
      if (dropped > 0) console.warn(`[ai] checklist_items: dropped ${dropped} invalid/duplicate items`);
      return items;
    },
    providers,
  );
  return { provider, items: result };
}

/** Phase 6: bug report from a failed checklist item. */
export async function generateBugReportContent(
  ctx: BugPromptContext,
  providers: Providers = DEFAULT_PROVIDERS,
): Promise<{ provider: ProviderName; report: GeneratedBugReport }> {
  const { provider, result } = await generateWithFallback(
    buildBugReportPrompt(ctx),
    { name: "bug_report", schema: BUG_REPORT_JSON_SCHEMA },
    (raw) => parseBugReport(raw, ctx),
    providers,
  );
  return { provider, report: result };
}
