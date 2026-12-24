import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { AppError, ErrorCode, toAppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { assertAllowedOrigin } from "@/lib/security/origin-guard";
import { verifyProxyToken } from "@/lib/security/proxy-token";
import {
  extractClientIp,
  getRateLimiter,
} from "@/lib/security/rate-limit";
import { isUnsafeHostname } from "@/lib/security/url-validator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MEDIA_BYTES = 40 * 1024 * 1024; // 40 MB safe cap for Vercel & mobile RAM

function assertSafeProxyTarget(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "URL media di dalam token tidak valid.",
    });
  }
  if (parsed.protocol !== "https:") {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Hanya skema https:// yang diizinkan untuk media proxy.",
    });
  }
  if (parsed.username || parsed.password) {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "URL media tidak boleh memuat kredensial.",
    });
  }
  if (isUnsafeHostname(parsed.hostname)) {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Target host media tidak diizinkan.",
    });
  }
  return parsed;
}

export async function GET(request: Request): Promise<Response> {
  const env = getServerEnv();
  const clientIp = extractClientIp(request.headers);

  try {
    // 1. Origin Guard (only allow requests from app's own domain)
    assertAllowedOrigin(request, env);

    // 2. Rate Limit check
    const limiter = getRateLimiter(
      env.RATE_LIMIT_MAX_PER_MINUTE,
      env.RATE_LIMIT_HOURLY_BUDGET
    );
    const rateDecision = limiter.check(clientIp);
    if (!rateDecision.allowed) {
      throw new AppError(
        rateDecision.reason === "hourly_budget"
          ? ErrorCode.QUOTA_EXCEEDED
          : ErrorCode.RATE_LIMITED,
        { retryAfterSeconds: rateDecision.retryAfterSeconds }
      );
    }

    // 3. Verify HMAC-signed proxy token
    const urlObj = new URL(request.url);
    const token = urlObj.searchParams.get("token") ?? "";
    if (!token) {
      return NextResponse.json(
        { ok: false, error: { message: "Parameter token wajib diisi." } },
        { status: 400 }
      );
    }

    const payload = verifyProxyToken(token);

    // 4. Anti-SSRF validation on decoded target URL
    const targetUrl = assertSafeProxyTarget(payload.url);

    // 5. Stream upstream media with no-referrer, no redirects (anti-SSRF hop bypass), and timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15_000);
    let upstream: Response;
    try {
      upstream = await fetch(targetUrl.toString(), {
        method: "GET",
        redirect: "error",
        referrerPolicy: "no-referrer",
        headers: {
          Accept: "*/*",
        },
        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { ok: false, error: { message: "Gagal mengambil media dari sumber." } },
        { status: 502 }
      );
    }

    // 6. Enforce 40 MB Content-Length limit
    const contentLengthHeader = upstream.headers.get("content-length");
    if (contentLengthHeader) {
      const lengthBytes = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(lengthBytes) && lengthBytes > MAX_MEDIA_BYTES) {
        await upstream.body.cancel().catch(() => {});
        return NextResponse.json(
          {
            ok: false,
            error: {
              message:
                "Ukuran video melebihi batas maksimal 40 MB untuk ekstraksi audio di browser.",
            },
          },
          { status: 413 }
        );
      }
    }

    const responseHeaders = new Headers({
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Type":
        upstream.headers.get("content-type") ?? "application/octet-stream",
    });
    if (contentLengthHeader) {
      responseHeaders.set("Content-Length", contentLengthHeader);
    }

    logger.info("media_proxy.stream_start", {
      host: targetUrl.hostname,
      contentLength: contentLengthHeader ?? "unknown",
      ip: clientIp,
    });

    // Stream directly without buffering the whole file in server memory
    return new Response(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    const appErr = toAppError(error);
    logger.warn("media_proxy.failed", {
      code: appErr.code,
      status: appErr.status,
      ip: clientIp,
    });
    return NextResponse.json(
      { ok: false, error: { code: appErr.code, message: appErr.message } },
      {
        status: appErr.status,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  }
}
