import crypto from "node:crypto";
import { AppError, ErrorCode } from "@/lib/errors";

const DEFAULT_TTL_SECONDS = 600; // 10 minutes
const EPHEMERAL_SECRET_KEY = Symbol.for("vd.ephemeral.proxy.secret");

function getEphemeralSecret(): Buffer {
  const g = globalThis as Record<symbol, Buffer | undefined>;
  if (!g[EPHEMERAL_SECRET_KEY]) {
    g[EPHEMERAL_SECRET_KEY] = crypto.randomBytes(32);
  }
  return g[EPHEMERAL_SECRET_KEY]!;
}

/**
 * Derives an HMAC-SHA256 signing key from PROXY_SIGNING_SECRET,
 * falling back to a domain-separated SHA-256 hash of RAPIDAPI_KEY,
 * or an ephemeral per-instance secret in mock/dev mode.
 */
function resolveSigningKey(): Buffer {
  const explicit = process.env.PROXY_SIGNING_SECRET?.trim();
  if (explicit) {
    return crypto.createHash("sha256").update(explicit).digest();
  }
  const rapidApiKey = process.env.RAPIDAPI_KEY?.trim();
  if (rapidApiKey) {
    return crypto
      .createHash("sha256")
      .update(`${rapidApiKey}:vd-media-proxy-v1`)
      .digest();
  }
  return getEphemeralSecret();
}

export interface ProxyTokenPayload {
  url: string;
  exp: number; // Unix timestamp in seconds
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function computeSignature(encodedPayload: string): Buffer {
  return crypto
    .createHmac("sha256", resolveSigningKey())
    .update(encodedPayload)
    .digest();
}

/**
 * Creates a signed HMAC-SHA256 token containing a media URL and expiry.
 */
export function signProxyToken(
  url: string,
  options?: { ttlSeconds?: number; nowSeconds?: number }
): string {
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttlSeconds = options?.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const payload: ProxyTokenPayload = {
    url,
    exp: nowSeconds + ttlSeconds,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = computeSignature(encodedPayload).toString("base64url");
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies HMAC-SHA256 signature and expiration of a proxy token.
 * Throws AppError (400/403) if invalid, tampered, or expired.
 */
export function verifyProxyToken(
  token: string,
  options?: { nowSeconds?: number }
): ProxyTokenPayload {
  const trimmed = token?.trim() ?? "";
  const dotIndex = trimmed.indexOf(".");
  if (dotIndex <= 0 || dotIndex !== trimmed.lastIndexOf(".")) {
    throw new AppError(ErrorCode.FORBIDDEN_ORIGIN, {
      message: "Token proxy media tidak valid.",
    });
  }

  const encodedPayload = trimmed.slice(0, dotIndex);
  const providedSigB64 = trimmed.slice(dotIndex + 1);
  if (!encodedPayload || !providedSigB64) {
    throw new AppError(ErrorCode.FORBIDDEN_ORIGIN, {
      message: "Token proxy media tidak lengkap.",
    });
  }

  const expectedSig = computeSignature(encodedPayload);
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(providedSigB64, "base64url");
  } catch {
    throw new AppError(ErrorCode.FORBIDDEN_ORIGIN, {
      message: "Tanda tangan token proxy tidak valid.",
    });
  }

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    throw new AppError(ErrorCode.FORBIDDEN_ORIGIN, {
      message: "Tanda tangan token proxy tidak cocok.",
    });
  }

  let parsed: unknown;
  try {
    const raw = Buffer.from(encodedPayload, "base64url").toString("utf8");
    parsed = JSON.parse(raw);
  } catch {
    throw new AppError(ErrorCode.INVALID_REQUEST, {
      message: "Isi token proxy tidak dapat dibaca.",
    });
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    typeof (parsed as ProxyTokenPayload).url !== "string" ||
    typeof (parsed as ProxyTokenPayload).exp !== "number"
  ) {
    throw new AppError(ErrorCode.INVALID_REQUEST, {
      message: "Struktur token proxy tidak valid.",
    });
  }

  const payload = parsed as ProxyTokenPayload;
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    throw new AppError(ErrorCode.FORBIDDEN_ORIGIN, {
      message: "Token proxy media sudah kedaluwarsa. Silakan muat ulang tautan.",
    });
  }

  return payload;
}
