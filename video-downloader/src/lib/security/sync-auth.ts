import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  extractClientIp,
  SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";

const MIN_SYNC_KEY_LENGTH = 16;

// Dedicated rate limiter for internal sync endpoints (anti brute-force token guessing)
const internalSyncLimiter = new SlidingWindowRateLimiter({
  maxPerMinute: 30,
  hourlyBudget: 1000,
});

export function resetInternalSyncRateLimiter(): void {
  internalSyncLimiter.reset();
}

function sha256Digest(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

/**
 * Verifies an HTTP Authorization Bearer token against the expected secret
 * using constant-time comparison (crypto.timingSafeEqual on SHA-256 digests
 * so secret length is not leaked and length mismatches never throw).
 * Fails closed when the secret is unset, empty, or shorter than 16 chars.
 */
export function verifyBearerToken(
  authorizationHeader: string | null | undefined,
  expectedSecret: string | undefined
): boolean {
  const expected = expectedSecret?.trim();
  if (!expected || expected.length < MIN_SYNC_KEY_LENGTH) {
    return false;
  }

  if (!authorizationHeader) {
    return false;
  }

  const trimmed = authorizationHeader.trim();
  const match = /^Bearer\s+(.+)$/i.exec(trimmed);
  if (!match) {
    return false;
  }

  const provided = match[1]?.trim() ?? "";
  if (!provided) {
    return false;
  }

  return crypto.timingSafeEqual(
    sha256Digest(provided),
    sha256Digest(expected)
  );
}

/**
 * Checks whether an incoming request carries a valid
 * `Authorization: Bearer <SYNC_API_KEY>` header and enforces brute-force rate limiting.
 * Returns a 401/429 NextResponse when rejected, or null when authorized.
 */
export function requireSyncAuth(request: Request): NextResponse | null {
  const clientIp = extractClientIp(request.headers);
  const rateDecision = internalSyncLimiter.check(clientIp);
  if (!rateDecision.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please slow down.",
        },
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
          "Retry-After": String(rateDecision.retryAfterSeconds),
        },
      }
    );
  }

  const expectedKey = process.env.SYNC_API_KEY;
  const authHeader = request.headers.get("authorization");

  if (!verifyBearerToken(authHeader, expectedKey)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Unauthorized: invalid or missing sync API key.",
        },
      },
      {
        status: 401,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
          "WWW-Authenticate": 'Bearer realm="internal-sync"',
        },
      }
    );
  }

  return null;
}
