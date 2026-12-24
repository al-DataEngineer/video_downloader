import { NextResponse } from "next/server";
import { getMediaCache } from "@/lib/cache/ttl-cache";
import { getServerEnv } from "@/lib/env";
import type { HealthResponse } from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse<HealthResponse>> {
  const env = getServerEnv();
  const cache = getMediaCache(env.CACHE_TTL_SECONDS, env.CACHE_MAX_ENTRIES);

  const payload: HealthResponse = {
    ok: true,
    service: "video-downloader",
    version: "2.1.0",
    mode: env.effectiveMode,
    timestamp: new Date().toISOString(),
    providers: {
      primary: {
        configured: env.hasPrimaryRapidApi,
        name: env.hasPrimaryRapidApi ? "rapidapi-primary" : "none",
        method: env.RAPIDAPI_METHOD,
      },
      fallback: {
        configured: env.hasFallbackRapidApi,
        name: env.hasFallbackRapidApi ? "rapidapi-fallback" : null,
      },
      mockEnabled: env.effectiveMode === "mock",
    },
    limits: {
      requestsPerMinute: env.RATE_LIMIT_MAX_PER_MINUTE,
      hourlyBudget: env.RATE_LIMIT_HOURLY_BUDGET,
      cacheTtlSeconds: env.CACHE_TTL_SECONDS,
    },
    cache: cache.stats(),
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
