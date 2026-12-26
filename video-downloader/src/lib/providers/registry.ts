import type { ServerEnv } from "@/lib/env";
import { AppError, ErrorCode } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { MockMediaProvider } from "@/lib/providers/mock-provider";
import { RapidApiGenericProvider } from "@/lib/providers/rapidapi-generic";
import { TikWmProvider } from "@/lib/providers/tikwm";
import type { MediaProvider, ProviderExtractInput } from "@/lib/providers/types";
import type { NormalizedMediaResult, PlatformId } from "@/types/media";

interface CircuitState {
  failures: number;
  openUntil: number;
}

const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 30_000;

const circuitStates = new Map<string, CircuitState>();

function isCircuitOpen(providerName: string, nowMs: number): boolean {
  const state = circuitStates.get(providerName);
  if (!state) return false;
  if (state.openUntil > nowMs) return true;
  if (state.openUntil > 0 && state.openUntil <= nowMs) {
    // Half-open trial allowed
    state.openUntil = 0;
    state.failures = 0;
  }
  return false;
}

function recordSuccess(providerName: string): void {
  circuitStates.delete(providerName);
}

function recordFailure(providerName: string, nowMs: number): void {
  const state = circuitStates.get(providerName) ?? { failures: 0, openUntil: 0 };
  state.failures += 1;
  if (state.failures >= FAILURE_THRESHOLD) {
    state.openUntil = nowMs + COOLDOWN_MS;
    logger.warn("provider.circuit_opened", {
      provider: providerName,
      cooldownMs: COOLDOWN_MS,
    });
  }
  circuitStates.set(providerName, state);
}

export function resetCircuitBreakers(): void {
  circuitStates.clear();
}

export function buildProviderChain(
  env: ServerEnv,
  platform?: PlatformId
): MediaProvider[] {
  if (env.effectiveMode === "mock") {
    return [new MockMediaProvider()];
  }

  const providers: MediaProvider[] = [];

  // Khusus TikTok: gunakan TikWM (hd=1) terlebih dahulu untuk varian HD/SD No WM,
  // Watermark, dan MP3 asli; otomatis fallback ke RapidAPI jika gagal.
  if (platform === "tiktok") {
    providers.push(new TikWmProvider());
  }

  if (env.hasPrimaryRapidApi && env.RAPIDAPI_ENDPOINT_URL) {
    providers.push(
      new RapidApiGenericProvider({
        name: `rapidapi-primary`,
        apiKey: env.RAPIDAPI_KEY.trim(),
        host: env.RAPIDAPI_HOST.trim(),
        endpointUrl: env.RAPIDAPI_ENDPOINT_URL,
        method: env.RAPIDAPI_METHOD,
        urlParam: env.RAPIDAPI_URL_PARAM.trim() || "url",
        timeoutMs: env.RAPIDAPI_TIMEOUT_MS,
      })
    );
  }

  if (env.hasFallbackRapidApi && env.FALLBACK_RAPIDAPI_ENDPOINT_URL) {
    providers.push(
      new RapidApiGenericProvider({
        name: `rapidapi-fallback`,
        apiKey: env.FALLBACK_RAPIDAPI_KEY.trim(),
        host: env.FALLBACK_RAPIDAPI_HOST.trim(),
        endpointUrl: env.FALLBACK_RAPIDAPI_ENDPOINT_URL,
        method: env.FALLBACK_RAPIDAPI_METHOD,
        urlParam: env.FALLBACK_RAPIDAPI_URL_PARAM.trim() || "url",
        timeoutMs: env.FALLBACK_RAPIDAPI_TIMEOUT_MS,
      })
    );
  }

  return providers;
}

/**
 * Executes extraction across the ordered provider chain with circuit breaker
 * and graceful fallback when a provider experiences transient failure.
 */
export async function extractWithProviders(
  input: ProviderExtractInput,
  providers: MediaProvider[]
): Promise<NormalizedMediaResult> {
  if (providers.length === 0) {
    throw new AppError(ErrorCode.PROVIDER_NOT_CONFIGURED);
  }

  let lastError: AppError | null = null;
  const nowMs = Date.now();

  for (const provider of providers) {
    if (isCircuitOpen(provider.name, nowMs)) {
      logger.warn("provider.skipped_circuit_open", {
        provider: provider.name,
        requestId: input.requestId,
      });
      continue;
    }

    try {
      const result = await provider.extract(input);
      recordSuccess(provider.name);
      return result;
    } catch (error) {
      const appErr =
        error instanceof AppError
          ? error
          : new AppError(ErrorCode.PROVIDER_UNAVAILABLE, { cause: error });
      lastError = appErr;

      // Do not fail over on deterministic user/media errors
      if (
        appErr.code === ErrorCode.MEDIA_NOT_FOUND ||
        appErr.code === ErrorCode.NO_FORMATS_AVAILABLE ||
        appErr.code === ErrorCode.INVALID_URL
      ) {
        throw appErr;
      }

      if (appErr.retryable || appErr.code === ErrorCode.PROVIDER_AUTH_ERROR) {
        recordFailure(provider.name, Date.now());
      }

      logger.warn("provider.attempt_failed", {
        provider: provider.name,
        code: appErr.code,
        requestId: input.requestId,
      });
    }
  }

  throw lastError ?? new AppError(ErrorCode.PROVIDER_UNAVAILABLE);
}
