import { NextRequest, NextResponse } from "next/server";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const MAX_TRACKED_KEYS = 10_000;
const buckets = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number) {
  if (buckets.size < MAX_TRACKED_KEYS) return;
  buckets.forEach((entry, key) => {
    if (now > entry.resetAt) {
      buckets.delete(key);
    }
  });
  if (buckets.size >= MAX_TRACKED_KEYS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) buckets.delete(oldestKey);
  }
}

/**
 * Extracts client IP preferring platform-verified headers (x-real-ip / x-vercel-forwarded-for)
 * to mitigate trivial X-Forwarded-For spoofing.
 */
export function extractClientIp(req: Request | NextRequest): string {
  const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }
  return "127.0.0.1";
}

export interface RateLimitOptions {
  namespace: string;
  identifier: string;
  maxRequests: number;
  windowMs: number;
}

export function checkRateLimitBucket(options: RateLimitOptions): {
  allowed: boolean;
  remaining: number;
  resetAt: number;
} {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const key = `${options.namespace}:${options.identifier}`;
  const existing = buckets.get(key);

  if (!existing || now > existing.resetAt) {
    const resetAt = now + options.windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: options.maxRequests - 1, resetAt };
  }

  if (existing.count >= options.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, options.maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Distributed rate-limit check backed by Upstash Redis REST API when
 * `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured.
 * Falls back to the bounded in-memory limiter for local/single-instance runs.
 */
export async function checkDistributedRateLimit(options: RateLimitOptions): Promise<{
  allowed: boolean;
  remaining: number;
  resetAt: number;
}> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) {
    return checkRateLimitBucket(options);
  }

  const key = `atelier_rl:${options.namespace}:${options.identifier}`;
  const windowSec = Math.max(1, Math.ceil(options.windowMs / 1000));

  try {
    const res = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, windowSec, "NX"],
      ]),
      cache: "no-store",
    });

    if (!res.ok) {
      return checkRateLimitBucket(options);
    }

    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 1);
    const resetAt = Date.now() + options.windowMs;
    return {
      allowed: count <= options.maxRequests,
      remaining: Math.max(0, options.maxRequests - count),
      resetAt,
    };
  } catch {
    return checkRateLimitBucket(options);
  }
}

export function clearRateLimitBucket(namespace: string, identifier: string): void {
  buckets.delete(`${namespace}:${identifier}`);
}

export async function clearDistributedRateLimitBucket(
  namespace: string,
  identifier: string
): Promise<void> {
  clearRateLimitBucket(namespace, identifier);
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) return;

  const key = `atelier_rl:${namespace}:${identifier}`;
  try {
    await fetch(`${redisUrl}/del/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${redisToken}` },
      cache: "no-store",
    });
  } catch {
    // Best-effort remote bucket cleanup
  }
}

export function enforceRateLimit(
  req: Request | NextRequest,
  options: Omit<RateLimitOptions, "identifier"> & { identifier?: string }
): NextResponse | null {
  const ip = extractClientIp(req);
  const identifier = options.identifier ? `${ip}:${options.identifier}` : ip;
  const result = checkRateLimitBucket({
    namespace: options.namespace,
    identifier,
    maxRequests: options.maxRequests,
    windowMs: options.windowMs,
  });

  if (!result.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please wait before retrying.",
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
        },
      }
    );
  }

  return null;
}
