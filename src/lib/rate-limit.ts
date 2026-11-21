import "server-only";

// In-memory sliding-window rate limiter. Good enough for basic abuse
// protection; on Vercel each serverless instance has its own memory, so
// the limit is per instance (best effort), and it resets on cold start.

const buckets = new Map<string, number[]>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): { ok: boolean; retryAfterMs: number } {
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return { ok: false, retryAfterMs: windowMs - (now - recent[0]) };
  }
  recent.push(now);
  buckets.set(key, recent);

  // Occasional cleanup so the map does not grow forever.
  if (buckets.size > 1000) {
    for (const [k, times] of buckets) {
      if (times.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
  return { ok: true, retryAfterMs: 0 };
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(h: Headers): string {
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}

/** Shared limit for ALL AI generation (checklists + bug reports). */
export const AI_RATE_LIMIT = 5;
export const AI_RATE_WINDOW_MS = 60_000;

/** Checks the shared AI rate limit for the current request's IP. */
export function checkAiRateLimit(h: Headers): { ok: true } | { ok: false; error: string; retryAfterSeconds: number } {
  const r = rateLimit(`ai:${clientIp(h)}`, AI_RATE_LIMIT, AI_RATE_WINDOW_MS);
  if (r.ok) return { ok: true };
  const retryAfterSeconds = Math.max(1, Math.ceil(r.retryAfterMs / 1000));
  return {
    ok: false,
    retryAfterSeconds,
    error: `Too many generation requests. Please wait ${retryAfterSeconds} s and try again.`,
  };
}
