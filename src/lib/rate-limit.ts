interface RateLimitBucket {
  timestamps: number[];
}

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 15;

// Keep buckets in memory across requests inside the same runtime instance.
const globalStore = globalThis as typeof globalThis & {
  __signMirrorRateLimit?: Map<string, RateLimitBucket>;
};

const buckets = (globalStore.__signMirrorRateLimit ??= new Map<string, RateLimitBucket>());

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
}

export function checkRateLimit(identifier: string): RateLimitResult {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const bucket = buckets.get(identifier) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = bucket.timestamps[0] ?? now;
    buckets.set(identifier, bucket);
    return {
      allowed: false,
      remaining: 0,
      limit: MAX_REQUESTS_PER_WINDOW,
      resetAt: oldest + WINDOW_MS,
    };
  }

  bucket.timestamps.push(now);
  buckets.set(identifier, bucket);

  // Opportunistic cleanup for stale keys.
  if (buckets.size > 500) {
    for (const [key, entry] of buckets.entries()) {
      const fresh = entry.timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else entry.timestamps = fresh;
    }
  }

  const oldest = bucket.timestamps[0] ?? now;
  return {
    allowed: true,
    remaining: Math.max(0, MAX_REQUESTS_PER_WINDOW - bucket.timestamps.length),
    limit: MAX_REQUESTS_PER_WINDOW,
    resetAt: oldest + WINDOW_MS,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip')?.trim() || 'local';
}
