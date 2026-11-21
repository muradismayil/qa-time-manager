import "server-only";
import { AI_UNAVAILABLE_MESSAGE, RETRY_DELAY_MS } from "./config";
import { buildChecklistPrompt, type PromptContext } from "./prompts";
import { AiError, callGemini, callGroq, type ProviderCall, type ProviderName } from "./providers";
import { InvalidOutputError, parseGeneratedItems, type GeneratedItem } from "./schema";
import type { ChecklistTypeValue } from "@/lib/checklist/constants";

export class AiUnavailableError extends Error {
  constructor() {
    super(AI_UNAVAILABLE_MESSAGE);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One provider call + validation. Invalid output becomes a retryable AiError. */
async function attempt(
  provider: ProviderName,
  call: ProviderCall,
  prompt: ReturnType<typeof buildChecklistPrompt>,
): Promise<GeneratedItem[]> {
  const raw = await call(prompt);
  try {
    const { items, dropped } = parseGeneratedItems(raw);
    if (dropped > 0) console.warn(`[ai] ${provider}: dropped ${dropped} invalid/duplicate items`);
    return items;
  } catch (e) {
    if (e instanceof InvalidOutputError) throw new AiError(provider, e.message, true);
    throw e;
  }
}

function describe(e: unknown): string {
  return e instanceof AiError ? e.message : e instanceof Error ? e.name : "unknown error";
}

/**
 * Gemini first (one retry for retryable errors), then Groq on ANY Gemini
 * failure. Throws AiUnavailableError only if Groq fails too.
 * `providers` is injectable for testing.
 */
export async function generateChecklistItems(
  type: ChecklistTypeValue,
  ctx: PromptContext,
  providers: { gemini: ProviderCall; groq: ProviderCall } = { gemini: callGemini, groq: callGroq },
): Promise<{ provider: ProviderName; items: GeneratedItem[] }> {
  const prompt = buildChecklistPrompt(type, ctx);

  try {
    return { provider: "Gemini", items: await attempt("Gemini", providers.gemini, prompt) };
  } catch (first) {
    console.warn(`[ai] attempt 1 failed: ${describe(first)}`);
    if (first instanceof AiError && first.retryable) {
      await sleep(RETRY_DELAY_MS);
      try {
        return { provider: "Gemini", items: await attempt("Gemini", providers.gemini, prompt) };
      } catch (second) {
        console.warn(`[ai] Gemini retry failed: ${describe(second)}`);
      }
    }
  }

  try {
    console.warn("[ai] falling back to Groq");
    return { provider: "Groq", items: await attempt("Groq", providers.groq, prompt) };
  } catch (e) {
    console.error(`[ai] Groq failed: ${describe(e)}`);
    throw new AiUnavailableError();
  }
}
