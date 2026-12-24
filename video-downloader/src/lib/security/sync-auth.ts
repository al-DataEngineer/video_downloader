import crypto from "node:crypto";
import { NextResponse } from "next/server";

function sha256Digest(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

/**
 * Verifies an HTTP Authorization Bearer token against the expected secret
 * using constant-time comparison (crypto.timingSafeEqual on SHA-256 digests
 * so secret length is not leaked and length mismatches never throw).
 */
export function verifyBearerToken(
  authorizationHeader: string | null | undefined,
  expectedSecret: string | undefined
): boolean {
  const expected = expectedSecret?.trim();
  if (!expected) {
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
 * `Authorization: Bearer <SYNC_API_KEY>` header.
 * Returns a 401 NextResponse when unauthorized, or null when valid.
 */
export function requireSyncAuth(request: Request): NextResponse | null {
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
          "WWW-Authenticate": 'Bearer realm="internal-sync"',
        },
      }
    );
  }

  return null;
}

