import { AppError, ErrorCode } from "@/lib/errors";
import { normalizeRapidApiPayload } from "@/lib/providers/rapidapi-generic";
import type { MediaProvider, ProviderExtractInput } from "@/lib/providers/types";
import type { NormalizedMediaResult } from "@/types/media";

const TIKWM_ENDPOINT = "https://www.tikwm.com/api/";
const DEFAULT_TIMEOUT_MS = 9_000;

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
      return normalizeRapidApiPayload(payload, {
        sourceUrl: input.url,
        platform: "tiktok",
        providerName: this.name,
        requestedFormat: input.requestedFormat,
      });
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
