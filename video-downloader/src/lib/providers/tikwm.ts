import { AppError, ErrorCode } from "@/lib/errors";
import { normalizeRapidApiPayload } from "@/lib/providers/rapidapi-generic";
import type { MediaProvider, ProviderExtractInput } from "@/lib/providers/types";
import {
  assertSafeProxyTarget,
  buildUpstreamHeaders,
} from "@/lib/security/media-proxy-guard";
import type { MediaFormat, NormalizedMediaResult } from "@/types/media";

const TIKWM_ENDPOINT = "https://www.tikwm.com/api/";
const DEFAULT_TIMEOUT_MS = 9_000;
const HEAD_PROBE_TIMEOUT_MS = 2_500;

async function probeContentLength(
  rawUrl: string,
  fetchImpl: typeof fetch
): Promise<number | null> {
  let targetUrl: URL;
  try {
    targetUrl = assertSafeProxyTarget(rawUrl);
  } catch {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEAD_PROBE_TIMEOUT_MS);
  try {
    const res = await fetchImpl(targetUrl.toString(), {
      method: "HEAD",
      redirect: "manual",
      referrerPolicy: "no-referrer",
      headers: buildUpstreamHeaders(targetUrl),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const cl = res.headers.get("content-length");
    if (!cl || !/^\d+$/.test(cl.trim())) return null;
    const bytes = Number.parseInt(cl.trim(), 10);
    return Number.isFinite(bytes) && bytes > 0 ? bytes : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function refineIdenticalVideoSizes(
  formats: MediaFormat[],
  fetchImpl: typeof fetch
): Promise<MediaFormat[]> {
  const videos = formats.filter((f) => f.kind === "video");
  if (videos.length < 2) return formats;

  // Trigger HEAD Content-Length probes only when TikWM reports identical sizes across video tiers
  const sizes = videos
    .map((v) => v.fileSizeBytes)
    .filter((s): s is number => typeof s === "number" && s > 0);
  const allEqual = sizes.length >= 2 && new Set(sizes).size === 1;
  if (!allEqual) return formats;

  const updated = await Promise.all(
    formats.map(async (format) => {
      if (format.kind !== "video") return format;
      const realSize = await probeContentLength(format.url, fetchImpl);
      return realSize ? { ...format, fileSizeBytes: realSize } : format;
    })
  );

  return updated;
}

export class TikWmProvider implements MediaProvider {
  public readonly name = "tikwm-tiktok";
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: { timeoutMs?: number; fetchImpl?: typeof fetch }) {
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public async extract(input: ProviderExtractInput): Promise<NormalizedMediaResult> {
    if (input.platform !== "tiktok") {
      throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
        message: "Provider TikWM hanya digunakan untuk TikTok.",
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    input.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const target = new URL(TIKWM_ENDPOINT);
      target.searchParams.set("url", input.url);
      target.searchParams.set("hd", "1");

      const response = await this.fetchImpl(target.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        cache: "no-store",
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
          details: { provider: this.name, status: response.status },
        });
      }

      const payload: unknown = await response.json();
      const normalized = normalizeRapidApiPayload(payload, {
        sourceUrl: input.url,
        platform: "tiktok",
        providerName: this.name,
        requestedFormat: input.requestedFormat,
      });

      const refinedFormats = await refineIdenticalVideoSizes(
        normalized.formats,
        this.fetchImpl
      );

      return {
        ...normalized,
        formats: refinedFormats,
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (
        error instanceof Error &&
        (error.name === "AbortError" || error.name === "TimeoutError")
      ) {
        throw new AppError(ErrorCode.PROVIDER_TIMEOUT, {
          details: { provider: this.name },
          cause: error,
        });
      }
      throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
        details: { provider: this.name },
        cause: error,
      });
    } finally {
      clearTimeout(timer);
      input.signal?.removeEventListener("abort", onExternalAbort);
    }
  }
}
