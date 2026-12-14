export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const requestBuckets = new Map<string, number[]>();

function readPositiveEnvInt(name: string): number {
  const raw = process.env[name]?.trim();
  const parsed = raw ? Number(raw) : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} environment variable must be a positive number.`);
  }
  return Math.floor(parsed);
}

export function getRateLimitConfig(): {
  windowMs: number;
  authMax: number;
  ingestMax: number;
} {
  return {
    windowMs: readPositiveEnvInt("RATE_LIMIT_WINDOW_MS"),
    authMax: readPositiveEnvInt("RATE_LIMIT_AUTH_MAX"),
    ingestMax: readPositiveEnvInt("RATE_LIMIT_INGEST_MAX"),
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Sliding-window rate limiter keyed by route + identifier.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = requestBuckets.get(key) ?? [];
  const activeTimestamps = timestamps.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= maxRequests) {
    const oldest = activeTimestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    requestBuckets.set(key, activeTimestamps);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  activeTimestamps.push(now);
  requestBuckets.set(key, activeTimestamps);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - activeTimestamps.length),
    retryAfterSeconds: 0,
  };
}
