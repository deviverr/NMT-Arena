// Lightweight in-memory token bucket keyed by an arbitrary id (e.g. user id).
// Good enough for a single-instance deploy / local Docker. A multi-instance
// production deploy should swap this for a shared store (Redis, Upstash, etc.).

type Bucket = { tokens: number; updatedAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitResult = { ok: boolean; retryAfterSeconds: number };

export function rateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  sweepRateLimits();
  const now = Date.now();
  const refillPerMs = limit / (windowSeconds * 1000);
  const bucket = buckets.get(key) ?? { tokens: limit, updatedAt: now };

  const elapsed = now - bucket.updatedAt;
  bucket.tokens = Math.min(limit, bucket.tokens + elapsed * refillPerMs);
  bucket.updatedAt = now;

  if (bucket.tokens < 1) {
    buckets.set(key, bucket);
    const retryAfterSeconds = Math.ceil((1 - bucket.tokens) / (refillPerMs * 1000));
    return { ok: false, retryAfterSeconds };
  }

  bucket.tokens -= 1;
  buckets.set(key, bucket);
  return { ok: true, retryAfterSeconds: 0 };
}

/** Best-effort client IP (first X-Forwarded-For hop set by our reverse proxy). */
export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

// Periodically drop idle buckets so the map does not grow without bound.
const SWEEP_EVERY_MS = 10 * 60 * 1000;
let lastSweep = Date.now();
export function sweepRateLimits(maxIdleMs = 60 * 60 * 1000) {
  const now = Date.now();
  if (now - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.updatedAt > maxIdleMs) buckets.delete(key);
  }
}
