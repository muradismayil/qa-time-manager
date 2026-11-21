import "server-only";
import {
  AI_TIMEOUT_MS,
  GEMINI_MODEL,
  GEMINI_THINKING_LEVEL,
  GEMINI_URL,
  GROQ_MODEL,
  GROQ_URL,
} from "./config";
import type { Prompt } from "./prompts";

export type ProviderName = "Gemini" | "Groq";

/**
 * Provider failure. `retryable` = 429, 5xx, timeout/network or invalid output.
 * Messages never contain API keys or response bodies.
 */
export class AiError extends Error {
  constructor(
    public provider: ProviderName,
    public reason: string,
    public retryable: boolean,
  ) {
    super(`${provider}: ${reason}`);
  }
}

/** JSON schema sent to the provider for structured output. */
export type OutputSchema = { name: string; schema: object };

export type ProviderCall = (prompt: Prompt, output: OutputSchema) => Promise<string>;

const isRetryableStatus = (status: number) => status === 429 || status === 408 || status >= 500;

async function postJson(
  provider: ProviderName,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new AiError(provider, timeout ? "timeout" : "network error", true);
  }
  if (!res.ok) {
    // Body is not logged/returned: it could echo request details.
    await res.body?.cancel().catch(() => {});
    throw new AiError(provider, `HTTP ${res.status}`, isRetryableStatus(res.status));
  }
  try {
    return await res.json();
  } catch {
    throw new AiError(provider, "unreadable response", true);
  }
}

/** Google Gemini generateContent with a JSON response schema. */
export const callGemini: ProviderCall = async (prompt, output) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("Gemini", "missing API key", false);

  const data = (await postJson(
    "Gemini",
    GEMINI_URL(GEMINI_MODEL),
    { "x-goog-api-key": key },
    {
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: "user", parts: [{ text: prompt.user }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: output.schema,
        thinkingConfig: { thinkingLevel: GEMINI_THINKING_LEVEL },
      },
    },
  )) as {
    promptFeedback?: { blockReason?: string };
    candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };

  if (data.promptFeedback?.blockReason)
    throw new AiError("Gemini", `prompt blocked (${data.promptFeedback.blockReason})`, true);
  const candidate = data.candidates?.[0];
  if (!candidate) throw new AiError("Gemini", "no candidates", true);
  if (candidate.finishReason && candidate.finishReason !== "STOP")
    throw new AiError("Gemini", `finishReason ${candidate.finishReason}`, true);
  const text = (candidate.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text) throw new AiError("Gemini", "empty output", true);
  return text;
};

/** Groq chat completions with strict JSON schema output. */
export const callGroq: ProviderCall = async (prompt, output) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new AiError("Groq", "missing API key", false);

  const data = (await postJson(
    "Groq",
    GROQ_URL,
    { Authorization: `Bearer ${key}` },
    {
      model: GROQ_MODEL,
      // Groq recommends putting all instructions in the user message for reasoning models.
      messages: [{ role: "user", content: `${prompt.system}\n\n---\n\n${prompt.user}` }],
      response_format: {
        type: "json_schema",
        json_schema: { name: output.name, strict: true, schema: output.schema },
      },
      include_reasoning: false,
      reasoning_effort: "low",
      stream: false,
    },
  )) as { choices?: { finish_reason?: string; message?: { content?: string | null } }[] };

  const choice = data.choices?.[0];
  if (choice?.finish_reason && choice.finish_reason !== "stop")
    throw new AiError("Groq", `finish_reason ${choice.finish_reason}`, true);
  const text = choice?.message?.content;
  if (!text) throw new AiError("Groq", "empty output", true);
  return text;
};
