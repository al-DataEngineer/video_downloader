import { NextResponse } from "next/server";
import { getMediaCache } from "@/lib/cache/ttl-cache";
import { insertDownloadLog } from "@/lib/db/neon";
import { getServerEnv } from "@/lib/env";
import { AppError, ErrorCode, toAppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import {
  buildProviderChain,
  extractWithProviders,
} from "@/lib/providers/registry";
import {
  assertAllowedOrigin,
  isHoneypotTriggered,
} from "@/lib/security/origin-guard";
import { readJsonWithSizeLimit } from "@/lib/security/http-security";
import { signProxyToken } from "@/lib/security/proxy-token";
import {
  extractClientIp,
  getRateLimiter,
} from "@/lib/security/rate-limit";
import { validateMediaUrl } from "@/lib/security/url-validator";
import {
  ExtractRequestSchema,
  type ExtractErrorPayload,
  type ExtractSuccessPayload,
  type NormalizedMediaResult,
} from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function buildErrorResponse(
  error: AppError,
  requestId: string,
  extraHeaders?: Record<string, string>
): NextResponse<ExtractErrorPayload> {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, max-age=0",
    "X-Request-Id": requestId,
    ...extraHeaders,
  };
  if (error.retryAfterSeconds && error.retryAfterSeconds > 0) {
    headers["Retry-After"] = String(error.retryAfterSeconds);
  }

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        retryable: error.retryable,
        ...(error.retryAfterSeconds
          ? { retryAfterSeconds: error.retryAfterSeconds }
          : {}),
        requestId,
      },
    },
    { status: error.status, headers }
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const startedAt = Date.now();
  const requestId =
    request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const env = getServerEnv();
  const clientIp = extractClientIp(request.headers);

  try {
    // 1. Origin / CSRF guard
    assertAllowedOrigin(request, env);

    // 2. Parse JSON body safely with strict 8 KB size limit
    const jsonResult = await readJsonWithSizeLimit(request);
    if (!jsonResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: jsonResult.code,
            message: jsonResult.message,
            retryable: false,
            requestId,
          },
        },
        {
          status: jsonResult.status,
          headers: {
            "Cache-Control": "no-store, max-age=0",
            "X-Request-Id": requestId,
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }
    const rawBody = jsonResult.data;

    const parsed = ExtractRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      throw new AppError(ErrorCode.INVALID_URL, {
        message: firstIssue ?? "Tautan tidak valid.",
      });
    }

    // 3. Honeypot anti-bot check
    if (isHoneypotTriggered(parsed.data.website)) {
      logger.warn("security.honeypot_triggered", { requestId, ip: clientIp });
      throw new AppError(ErrorCode.BOT_DETECTED);
    }

    // 4. Sliding-window rate limit + hourly quota guard
    const limiter = getRateLimiter(
      env.RATE_LIMIT_MAX_PER_MINUTE,
      env.RATE_LIMIT_HOURLY_BUDGET
    );
    const rateDecision = limiter.check(clientIp);

    const rateHeaders: Record<string, string> = {
      "X-RateLimit-Limit": String(rateDecision.limit),
      "X-RateLimit-Remaining": String(rateDecision.remaining),
      "X-RateLimit-Reset": rateDecision.resetAt.toISOString(),
    };

    if (!rateDecision.allowed) {
      const code =
        rateDecision.reason === "hourly_budget"
          ? ErrorCode.QUOTA_EXCEEDED
          : ErrorCode.RATE_LIMITED;
      logger.warn("security.rate_limited", {
        requestId,
        ip: clientIp,
        reason: rateDecision.reason,
      });
      throw new AppError(code, {
        retryAfterSeconds: rateDecision.retryAfterSeconds,
      });
    }

    // 5. Anti-SSRF URL validation & tracking-param sanitization
    const validated = validateMediaUrl(parsed.data.url);
    const requestedFormat = parsed.data.requestedFormat;

    // 6. LRU TTL Cache + Request Coalescing (includes requestedFormat in key)
    const cache = getMediaCache<NormalizedMediaResult>(
      env.CACHE_TTL_SECONDS,
      env.CACHE_MAX_ENTRIES
    );
    const cacheKey = `${env.effectiveMode}:${validated.platform}:${validated.normalizedUrl}:${requestedFormat ?? "default"}`;
    const providers = buildProviderChain(env, validated.platform);

    const { value, status: cacheStatus } = await cache.getOrCoalesce(
      cacheKey,
      () =>
        extractWithProviders(
          {
            url: validated.normalizedUrl,
            platform: validated.platform,
            requestId,
            requestedFormat,
          },
          providers
        )
    );

    const durationMs = Math.max(0, Date.now() - startedAt);
    const responseData: NormalizedMediaResult = {
      ...value,
      formats: value.formats.map((format) =>
        format.kind === "video" && format.hasAudio !== false
          ? {
              ...format,
              audioProxyToken: signProxyToken(format.url, { ttlSeconds: 600 }),
            }
          : format
      ),
      cached: cacheStatus !== "miss",
    };

    // Non-fatal staging buffer logging to Neon PostgreSQL
    try {
      await insertDownloadLog({
        url: validated.normalizedUrl,
        platform: validated.platform,
        title: responseData.title,
        requestedFormat: requestedFormat ?? null,
      });
    } catch (dbError) {
      logger.error("db.insert_download_log_failed", {
        requestId,
        platform: validated.platform,
        error:
          dbError instanceof Error ? dbError.message : "Unknown database error",
      });
    }

    logger.info("extract.success", {
      requestId,
      platform: validated.platform,
      provider: responseData.provider,
      cacheStatus,
      formatCount: responseData.formats.length,
      durationMs,
      ip: clientIp,
    });

    const payload: ExtractSuccessPayload = {
      ok: true,
      data: responseData,
      meta: {
        requestId,
        durationMs,
        cacheStatus,
        rateLimit: {
          remaining: rateDecision.remaining,
          limit: rateDecision.limit,
          resetAt: rateDecision.resetAt.toISOString(),
        },
      },
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Request-Id": requestId,
        "X-Cache-Status": cacheStatus,
        ...rateHeaders,
      },
    });
  } catch (error) {
    const appErr = toAppError(error);
    logger.warn("extract.failed", {
      requestId,
      code: appErr.code,
      status: appErr.status,
      durationMs: Math.max(0, Date.now() - startedAt),
      ip: clientIp,
    });
    return buildErrorResponse(appErr, requestId);
  }
}
