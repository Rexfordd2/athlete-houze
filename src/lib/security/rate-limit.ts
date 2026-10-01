/**
 * Cookie-less soft security helpers for beta hardening.
 * No session cookies are introduced here — CSRF for cookie auth remains N/A
 * until a later authorized auth prompt.
 */

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterMs: number;
}

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

/** Sliding-window in-memory limiter (per isolate). Suitable for Worker soft limits. */
export function checkRateLimit(
  key: string,
  opts: { limit: number; windowMs: number; now?: number } = {
    limit: 30,
    windowMs: 60_000,
  },
): RateLimitResult {
  const now = opts.now ?? Date.now();
  const windowMs = opts.windowMs;
  const limit = opts.limit;
  const bucket = buckets.get(key) ?? { timestamps: [] };
  const cutoff = now - windowMs;
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    buckets.set(key, bucket);
    return {
      ok: false,
      remaining: 0,
      retryAfterMs: Math.max(0, oldest + windowMs - now),
    };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    ok: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterMs: 0,
  };
}

export function resetRateLimitBucketsForTests(): void {
  buckets.clear();
}

export function clientKeyFromRequest(parts: {
  ip?: string | null;
  route: string;
}): string {
  const ip = (parts.ip ?? "unknown").slice(0, 64);
  return `${parts.route}:${ip}`;
}
