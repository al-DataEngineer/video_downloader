import { AppError, ErrorCode } from "@/lib/errors";
import { isUnsafeHostname } from "@/lib/security/url-validator";

const MAX_REDIRECT_HOPS = 4;
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const TIKTOK_CDN_SUFFIXES = [
  "tiktokcdn.com",
  "tiktokcdn-us.com",
  "tiktokcdn-eu.com",
  "tiktokv.com",
  "tiktokv.us",
  "tiktok.com",
  "ibyteimg.com",
  "byteoversea.com",
  "muscdn.com",
  "tikcdn.io",
  "snssdk.com",
] as const;

const INSTAGRAM_CDN_SUFFIXES = [
  "cdninstagram.com",
  "instagram.com",
] as const;

const FACEBOOK_CDN_SUFFIXES = [
  "fbcdn.net",
  "facebook.com",
  "fb.watch",
] as const;

const X_CDN_SUFFIXES = [
  "twimg.com",
  "x.com",
  "twitter.com",
] as const;

const YOUTUBE_CDN_SUFFIXES = [
  "googlevideo.com",
  "youtube.com",
  "ytimg.com",
] as const;

function matchesSuffix(hostname: string, suffixes: readonly string[]): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.+$/, "");
  return suffixes.some((s) => host === s || host.endsWith(`.${s}`));
}

export function isTikTokCdnHost(hostname: string): boolean {
  return matchesSuffix(hostname, TIKTOK_CDN_SUFFIXES);
}

export function isInstagramCdnHost(hostname: string): boolean {
  return matchesSuffix(hostname, INSTAGRAM_CDN_SUFFIXES);
}

export function isFacebookCdnHost(hostname: string): boolean {
  return matchesSuffix(hostname, FACEBOOK_CDN_SUFFIXES);
}

export function isXCdnHost(hostname: string): boolean {
  return matchesSuffix(hostname, X_CDN_SUFFIXES);
}

export function isYouTubeCdnHost(hostname: string): boolean {
  return matchesSuffix(hostname, YOUTUBE_CDN_SUFFIXES);
}

export function isKnownMediaCdnHost(hostname: string): boolean {
  return (
    isTikTokCdnHost(hostname) ||
    isInstagramCdnHost(hostname) ||
    isFacebookCdnHost(hostname) ||
    isXCdnHost(hostname) ||
    isYouTubeCdnHost(hostname)
  );
}

/**
 * Validasi anti-SSRF ketat untuk target URL media proxy (dan setiap hop redirect).
 * - Wajib protokol https:
 * - Tolak kredensial tertanam (user:pass@host)
 * - Tolak port non-standar selain 443
 * - Tolak IP privat, loopback, link-local, metadata cloud, dan IPv6 literal
 */
export function assertSafeProxyTarget(rawUrl: string): URL {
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
  if (parsed.port && parsed.port !== "443") {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Port khusus tidak diizinkan untuk media proxy.",
    });
  }
  if (isUnsafeHostname(parsed.hostname)) {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Target host media tidak diizinkan.",
    });
  }
  return parsed;
}

export function buildUpstreamHeaders(targetUrl: URL): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "*/*",
    "User-Agent": BROWSER_USER_AGENT,
    "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  };

  if (isTikTokCdnHost(targetUrl.hostname)) {
    headers.Referer = "https://www.tiktok.com/";
  } else if (isInstagramCdnHost(targetUrl.hostname)) {
    headers.Referer = "https://www.instagram.com/";
  } else if (isFacebookCdnHost(targetUrl.hostname)) {
    headers.Referer = "https://www.facebook.com/";
  } else if (isXCdnHost(targetUrl.hostname)) {
    headers.Referer = "https://x.com/";
  } else if (isYouTubeCdnHost(targetUrl.hostname)) {
    headers.Referer = "https://www.youtube.com/";
  }

  return headers;
}

function isRedirectStatus(status: number): boolean {
  return (
    status === 301 ||
    status === 302 ||
    status === 303 ||
    status === 307 ||
    status === 308
  );
}

export interface SafeFetchResult {
  response: Response;
  finalUrl: URL;
  redirectsFollowed: number;
}

/**
 * Mengambil stream media upstream dengan validasi ulang anti-SSRF pada setiap hop redirect.
 * Mencegah crash `redirect: "error"` saat CDN TikTok mengembalikan HTTP 302/307.
 */
export async function fetchWithSafeRedirects(
  initialUrl: URL,
  options?: {
    timeoutMs?: number;
    maxRedirects?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<SafeFetchResult> {
  const timeoutMs = options?.timeoutMs ?? 15_000;
  const maxRedirects = options?.maxRedirects ?? MAX_REDIRECT_HOPS;
  const fetchFn = options?.fetchImpl ?? fetch;

  let currentUrl = assertSafeProxyTarget(initialUrl.toString());

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetchFn(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        referrerPolicy: "no-referrer",
        headers: buildUpstreamHeaders(currentUrl),
        cache: "no-store",
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new AppError(ErrorCode.PROVIDER_TIMEOUT, {
          message:
            "Waktu tunggu ke server media habis. Silakan klik tombol 'Buka' atau coba lagi.",
          cause: error,
        });
      }
      throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
        message:
          "Server media tujuan menolak atau memutus koneksi. Coba gunakan tombol 'Buka' atau 'Download' langsung.",
        cause: error,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!isRedirectStatus(response.status)) {
      return {
        response,
        finalUrl: currentUrl,
        redirectsFollowed: hop,
      };
    }

    // Consume/cancel redirect body so socket doesn't leak
    await response.body?.cancel().catch(() => {});

    if (hop === maxRedirects) {
      throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
        message:
          "Terlalu banyak pengalihan dari server media. Silakan unduh langsung melalui tombol 'Buka'.",
      });
    }

    const location = response.headers.get("location");
    if (!location) {
      throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
        message: "Pengalihan tautan media dari server sumber tidak valid.",
      });
    }

    let nextRawUrl: string;
    try {
      nextRawUrl = new URL(location, currentUrl).toString();
    } catch {
      throw new AppError(ErrorCode.INVALID_URL, {
        message: "Alamat pengalihan media tidak valid.",
      });
    }

    // Wajib validasi ulang anti-SSRF pada setiap hop redirect!
    currentUrl = assertSafeProxyTarget(nextRawUrl);
  }

  throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
    message: "Gagal mengambil stream media setelah beberapa percobaan.",
  });
}

