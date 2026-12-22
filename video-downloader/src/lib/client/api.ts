import type {
  ExtractResponsePayload,
  ExtractSuccessPayload,
  HealthResponse,
  RequestedFormat,
} from "@/types/media";

const SESSION_CACHE_PREFIX = "vd_extract_v1:";
const SESSION_CACHE_TTL_MS = 120_000;

interface CachedSessionItem {
  expiresAt: number;
  payload: ExtractSuccessPayload;
}

export class ClientApiError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly status: number;

  constructor(options: {
    message: string;
    code: string;
    retryable: boolean;
    status: number;
  }) {
    super(options.message);
    this.name = "ClientApiError";
    this.code = options.code;
    this.retryable = options.retryable;
    this.status = options.status;
  }
}

function readSessionCache(urlKey: string): ExtractSuccessPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${urlKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSessionItem;
    if (!parsed.expiresAt || parsed.expiresAt <= Date.now()) {
      window.sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${urlKey}`);
      return null;
    }
    return parsed.payload;
  } catch {
    return null;
  }
}

function writeSessionCache(urlKey: string, payload: ExtractSuccessPayload): void {
  if (typeof window === "undefined") return;
  try {
    const item: CachedSessionItem = {
      expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
      payload,
    };
    window.sessionStorage.setItem(
      `${SESSION_CACHE_PREFIX}${urlKey}`,
      JSON.stringify(item)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSessionMediaCache(): void {
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key?.startsWith(SESSION_CACHE_PREFIX)) keys.push(key);
    }
    for (const key of keys) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function extractMedia(
  url: string,
  options?: {
    website?: string;
    requestedFormat?: RequestedFormat;
    bypassSessionCache?: boolean;
  }
): Promise<ExtractSuccessPayload> {
  const normalizedKey = url.trim();
  const cacheKey = `${normalizedKey}::${options?.requestedFormat ?? "default"}`;

  if (!options?.bypassSessionCache) {
    const cached = readSessionCache(cacheKey);
    if (cached) {
      return {
        ...cached,
        data: { ...cached.data, cached: true },
        meta: { ...cached.meta, cacheStatus: "hit" },
      };
    }
  }

  let response: Response;
  try {
    response = await fetch("/api/v1/extract", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        url: normalizedKey,
        website: options?.website ?? "",
        ...(options?.requestedFormat
          ? { requestedFormat: options.requestedFormat }
          : {}),
      }),
    });
  } catch {
    throw new ClientApiError({
      message: "Tidak dapat terhubung ke server. Periksa koneksi internetmu.",
      code: "NETWORK_ERROR",
      retryable: true,
      status: 0,
    });
  }

  let payload: ExtractResponsePayload | null = null;
  try {
    payload = (await response.json()) as ExtractResponsePayload;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.ok) {
    const err = payload && !payload.ok ? payload.error : null;
    throw new ClientApiError({
      message:
        err?.message ??
        "Terjadi kesalahan saat memproses tautan. Silakan coba lagi.",
      code: err?.code ?? "UNKNOWN_ERROR",
      retryable: err?.retryable ?? response.status >= 500,
      status: response.status,
    });
  }

  writeSessionCache(cacheKey, payload);
  return payload;
}

export async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const response = await fetch("/api/v1/health", {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as HealthResponse;
  } catch {
    return null;
  }
}
