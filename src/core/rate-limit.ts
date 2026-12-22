export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
  prune(now?: number): number;
  reset(): void;
  size(): number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

// shortcut: in-memory IP buckets do not synchronize across horizontal replicas, upgrade to Redis/Valkey token bucket when scaling past a single node.
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  maxBuckets?: number;
}): RateLimiter {
  const { windowMs, maxRequests, maxBuckets = 5_000 } = options;
  const buckets = new Map<string, Bucket>();
  let lastPruneAt = 0;

  function prune(now = Date.now()): number {
    let removed = 0;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
        removed += 1;
      }
    }
    lastPruneAt = now;
    return removed;
  }

  function check(key: string, now = Date.now()): RateLimitResult {
    if (now - lastPruneAt >= windowMs || buckets.size > maxBuckets) {
      prune(now);
    }

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (buckets.size >= maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
        }
      }
      const resetAt = now + windowMs;
      buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        resetAt,
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000),
      );
      return {
        allowed: false,
        remaining: 0,
        resetAt: existing.resetAt,
        retryAfterSeconds,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - existing.count),
      resetAt: existing.resetAt,
      retryAfterSeconds: 0,
    };
  }

  return {
    check,
    prune,
    reset: () => {
      buckets.clear();
      lastPruneAt = 0;
    },
    size: () => buckets.size,
  };
}

export const feedbackRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
});

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}
