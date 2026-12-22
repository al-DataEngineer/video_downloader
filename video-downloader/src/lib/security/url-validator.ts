import { AppError, ErrorCode } from "@/lib/errors";
import type { PlatformId } from "@/types/media";

interface PlatformRule {
  id: Exclude<PlatformId, "unknown">;
  domains: readonly string[];
}

export const PLATFORM_RULES: readonly PlatformRule[] = [
  {
    id: "tiktok",
    domains: ["tiktok.com", "vt.tiktok.com", "vm.tiktok.com", "www.tiktok.com"],
  },
  {
    id: "instagram",
    domains: ["instagram.com", "www.instagram.com", "instagr.am"],
  },
  {
    id: "facebook",
    domains: [
      "facebook.com",
      "www.facebook.com",
      "m.facebook.com",
      "web.facebook.com",
      "fb.watch",
      "fb.com",
    ],
  },
  {
    id: "x",
    domains: ["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"],
  },
  {
    id: "youtube",
    domains: [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "youtu.be",
      "music.youtube.com",
    ],
  },
] as const;

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "igshid",
  "igsh",
  "si",
  "ref",
  "ref_src",
  "ref_url",
  "is_from_webapp",
  "sender_device",
  "web_id",
  "feature",
  "pp",
  "_r",
]);

const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^metadata\.google\.internal$/i,
  /^metadata\.azure\.internal$/i,
];

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((p) => Number.parseInt(p, 10));
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = octets as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isIpv6OrNumericIp(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, "");
  // Any IPv6 literal
  if (clean.includes(":")) return true;
  // Pure decimal or hex IP encoding (e.g. 2130706433 or 0x7f000001)
  if (/^\d+$/.test(clean) || /^0x[0-9a-f]+$/i.test(clean)) return true;
  // Shortened IPv4 like 127.1
  if (/^\d+\.\d+$/.test(clean) || /^\d+\.\d+\.\d+$/.test(clean)) return true;
  return false;
}

export function isUnsafeHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalized) return true;
  if (PRIVATE_HOSTNAME_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return true;
  }
  if (isIpv6OrNumericIp(normalized)) return true;
  if (isPrivateIpv4(normalized)) return true;
  return false;
}

export function detectPlatform(hostname: string): PlatformId {
  const host = hostname.trim().toLowerCase().replace(/\.+$/, "");
  for (const rule of PLATFORM_RULES) {
    for (const domain of rule.domains) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        return rule.id;
      }
    }
  }
  return "unknown";
}

export function sanitizeTrackingParams(url: URL): URL {
  const sanitized = new URL(url.toString());
  const keysToDelete: string[] = [];

  sanitized.searchParams.forEach((_value, key) => {
    const lower = key.toLowerCase();
    if (TRACKING_PARAMS.has(lower) || lower.startsWith("utm_")) {
      keysToDelete.push(key);
    }
  });

  for (const key of keysToDelete) {
    sanitized.searchParams.delete(key);
  }

  sanitized.hash = "";
  return sanitized;
}

export interface ValidatedMediaUrl {
  originalUrl: string;
  normalizedUrl: string;
  hostname: string;
  platform: Exclude<PlatformId, "unknown">;
}

/**
 * Validates and sanitizes an incoming media URL with strict anti-SSRF and domain allowlist checks.
 * Throws AppError on invalid, unsafe, or unsupported URLs.
 */
export function validateMediaUrl(rawInput: string): ValidatedMediaUrl {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 2048) {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Masukkan tautan video yang valid (maksimal 2048 karakter).",
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Format tautan tidak valid. Sertakan https:// di awal tautan.",
    });
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Hanya tautan http:// atau https:// yang diizinkan.",
    });
  }

  if (parsed.username || parsed.password) {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Tautan tidak boleh memuat kredensial pengguna.",
    });
  }

  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Port khusus pada tautan tidak diizinkan.",
    });
  }

  if (isUnsafeHostname(parsed.hostname)) {
    throw new AppError(ErrorCode.INVALID_URL, {
      message: "Alamat host lokal atau privat tidak diizinkan.",
    });
  }

  // Upgrade plain HTTP to HTTPS for canonical cache key & safer upstream fetch
  if (parsed.protocol === "http:") {
    parsed.protocol = "https:";
  }

  const platform = detectPlatform(parsed.hostname);
  if (platform === "unknown") {
    throw new AppError(ErrorCode.UNSUPPORTED_PLATFORM);
  }

  const sanitized = sanitizeTrackingParams(parsed);
  sanitized.hostname = sanitized.hostname.toLowerCase();

  return {
    originalUrl: trimmed,
    normalizedUrl: sanitized.toString(),
    hostname: sanitized.hostname,
    platform,
  };
}
