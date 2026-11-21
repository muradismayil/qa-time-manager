import "server-only";

// Single place for AI settings. Model names change often — check the
// provider docs before changing them (verified 2026-11-21).

/**
 * Google Gemini — primary. Current stable Flash-Lite model (recommended by
 * Google for new projects). Measured 2026-11-21 on the free tier:
 * gemini-3.8-flash and gemini-3.6-flash took 37–90 s or timed out, which
 * does not fit the 20 s timeout; 3.5-flash-lite answers in ~2 s.
 */
export const GEMINI_MODEL = "gemini-3.5-flash-lite";
/** Lowest thinking level the model allows (keeps latency low). */
export const GEMINI_THINKING_LEVEL = "MINIMAL";
export const GEMINI_URL = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

/** Groq (OpenAI-compatible) — fallback. Production model with strict JSON schema. */
export const GROQ_MODEL = "openai/gpt-oss-20b";
export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

/** Per-request timeout for every provider call. */
export const AI_TIMEOUT_MS = 20_000;
/** Pause before the single Gemini retry. */
export const RETRY_DELAY_MS = 1_000;

export const MIN_ITEMS = 8;
export const MAX_ITEMS = 25;

export const AI_UNAVAILABLE_MESSAGE = "AI is unavailable right now, try again in a minute";
