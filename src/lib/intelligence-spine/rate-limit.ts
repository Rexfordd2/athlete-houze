/**
 * In-memory sliding-window rate limiter for app-report ingestion.
 * Suitable for single-isolate Workers / Node processes. Not a global cluster limiter.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function checkRateLimit(opts: {
  key: string;
  limit?: number;
  windowMs?: number;
  nowMs?: number;
}): { ok: true; remaining: number } | { ok: false; retryAfterMs: number } {
  const limit = opts.limit ?? Number(process.env.APP_REPORT_RATE_LIMIT ?? 60);
  const windowMs =
    opts.windowMs ?? Number(process.env.APP_REPORT_RATE_WINDOW_MS ?? 60_000);
  const now = opts.nowMs ?? Date.now();
  const existing = buckets.get(opts.key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(opts.key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: Math.max(0, limit - 1) };
  }

  if (existing.count >= limit) {
    return { ok: false, retryAfterMs: Math.max(0, existing.resetAt - now) };
  }

  existing.count += 1;
  return { ok: true, remaining: Math.max(0, limit - existing.count) };
}

/** Test helper */
export function resetRateLimitBuckets(): void {
  buckets.clear();
}
