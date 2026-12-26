import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { AppError, ErrorCode, toAppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import {
  assertSafeProxyTarget,
  fetchWithSafeRedirects,
} from "@/lib/security/media-proxy-guard";
import { assertAllowedOrigin } from "@/lib/security/origin-guard";
import { verifyProxyToken } from "@/lib/security/proxy-token";
import {
  extractClientIp,
  getRateLimiter,
} from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_MEDIA_BYTES = 40 * 1024 * 1024; // 40 MB safe cap for Vercel & mobile RAM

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
    const initialTarget = assertSafeProxyTarget(payload.url);

    // 5. Stream upstream media with browser UA, platform Referer, safe redirect hops, and timeout
    const { response: upstream, finalUrl, redirectsFollowed } =
      await fetchWithSafeRedirects(initialTarget, { timeoutMs: 15_000 });

    if (!upstream.ok || !upstream.body) {
      logger.warn("media_proxy.upstream_rejected", {
        host: finalUrl.hostname,
        upstreamStatus: upstream.status,
        redirectsFollowed,
        ip: clientIp,
      });

      const statusMessage =
        upstream.status === 403
          ? "Server CDN menolak akses otomatis. Silakan klik tombol 'Download' atau 'Buka' langsung pada tab Video."
          : upstream.status === 404 || upstream.status === 410
            ? "Tautan media sudah kedaluwarsa. Silakan ambil ulang link videonya."
            : "Gagal mengambil media dari sumber. Silakan coba lagi atau gunakan tombol 'Buka'.";

      return NextResponse.json(
        {
          ok: false,
          error: {
            code:
              upstream.status === 404 || upstream.status === 410
                ? ErrorCode.MEDIA_NOT_FOUND
                : ErrorCode.PROVIDER_UNAVAILABLE,
            message: statusMessage,
          },
        },
        {
          status: upstream.status === 404 || upstream.status === 410 ? 404 : 502,
          headers: {
            "Cache-Control": "no-store, max-age=0",
            "X-Content-Type-Options": "nosniff",
          },
        }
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

    const rawContentType =
      upstream.headers.get("content-type") ?? "application/octet-stream";
    const safeContentType = rawContentType.replace(/[\r\n]/g, "").trim();
    const lowerContentType = safeContentType.toLowerCase();

    // Tolak halaman blokir HTML/JSON yang menyamar sebagai HTTP 200 dari CDN
    if (
      lowerContentType.startsWith("text/html") ||
      lowerContentType.startsWith("application/json")
    ) {
      await upstream.body.cancel().catch(() => {});
      logger.warn("media_proxy.unexpected_content_type", {
        host: finalUrl.hostname,
        contentType: safeContentType,
        ip: clientIp,
      });
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: ErrorCode.PROVIDER_UNAVAILABLE,
            message:
              "Server CDN mengembalikan halaman bukan media. Silakan klik tombol 'Download' atau 'Buka' langsung pada tab Video.",
          },
        },
        {
          status: 502,
          headers: {
            "Cache-Control": "no-store, max-age=0",
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }

    const responseHeaders = new Headers({
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": safeContentType || "application/octet-stream",
    });
    if (contentLengthHeader && /^\d+$/.test(contentLengthHeader.trim())) {
      responseHeaders.set("Content-Length", contentLengthHeader.trim());
    }

    logger.info("media_proxy.stream_start", {
      host: finalUrl.hostname,
      redirectsFollowed,
      contentLength: contentLengthHeader ?? "unknown",
      ip: clientIp,
    });

    // True streaming — never buffers whole video in server memory
    return new Response(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    const appErr = toAppError(error);
    const causeMsg =
      error instanceof Error && error.cause instanceof Error
        ? error.cause.message
        : error instanceof Error
          ? error.message
          : "unknown";

    logger.warn("media_proxy.failed", {
      code: appErr.code,
      status: appErr.status,
      reason: causeMsg.slice(0, 160),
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
