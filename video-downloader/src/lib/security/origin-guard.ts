import { AppError, ErrorCode } from "@/lib/errors";
import type { ServerEnv } from "@/lib/env";

function normalizeOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isHoneypotTriggered(websiteField: unknown): boolean {
  return typeof websiteField === "string" && websiteField.trim().length > 0;
}

/**
 * Validates that cross-origin browser requests originate from the same host
 * or an explicitly allowlisted origin in ALLOWED_ORIGINS.
 */
export function assertAllowedOrigin(request: Request, env: ServerEnv): void {
  if (!env.ENFORCE_ORIGIN_CHECK) {
    return;
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");

  // Requests without Origin/Referer (e.g., server-side checks, curl, integration tests)
  // pass origin check and remain governed by rate limiting & schema validation.
  const candidateRaw = originHeader || (refererHeader ? normalizeOrigin(refererHeader) : null);
  if (!candidateRaw) {
    return;
  }

  const candidateOrigin = normalizeOrigin(candidateRaw);
  if (!candidateOrigin) {
    throw new AppError(ErrorCode.FORBIDDEN_ORIGIN);
  }

  const candidateHost = new URL(candidateOrigin).host.toLowerCase();
  const requestHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    ?.trim()
    .toLowerCase();

  // Same-origin match
  if (requestHost && candidateHost === requestHost) {
    return;
  }

  // Explicit allowlist match
  if (env.allowedOriginsList.includes(candidateOrigin)) {
    return;
  }

  // Local dev convenience
  if (
    env.NODE_ENV !== "production" &&
    (candidateHost.startsWith("localhost:") ||
      candidateHost === "localhost" ||
      candidateHost.startsWith("127.0.0.1:") ||
      candidateHost === "127.0.0.1")
  ) {
    return;
  }

  throw new AppError(ErrorCode.FORBIDDEN_ORIGIN);
}
