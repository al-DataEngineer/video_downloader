import { z } from "zod";

const booleanString = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined || val.trim() === "") return defaultValue;
      const normalized = val.trim().toLowerCase();
      return normalized === "true" || normalized === "1" || normalized === "yes";
    });

const intString = (defaultValue: number, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined || val.trim() === "") return defaultValue;
      const parsed = Number.parseInt(val.trim(), 10);
      if (!Number.isFinite(parsed)) return defaultValue;
      return Math.min(max, Math.max(min, parsed));
    });

const optionalUrlString = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  })
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "URL provider harus menggunakan http:// atau https://" }
  );

const ServerEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .optional()
    .default("development"),

  // Primary RapidAPI provider
  RAPIDAPI_KEY: z.string().optional().default(""),
  RAPIDAPI_HOST: z.string().optional().default(""),
  RAPIDAPI_ENDPOINT_URL: optionalUrlString,
  RAPIDAPI_METHOD: z
    .enum(["GET", "POST"])
    .optional()
    .default("GET"),
  RAPIDAPI_URL_PARAM: z.string().optional().default("url"),
  RAPIDAPI_TIMEOUT_MS: intString(12000, 2000, 22000),

  // Optional fallback RapidAPI provider
  FALLBACK_RAPIDAPI_KEY: z.string().optional().default(""),
  FALLBACK_RAPIDAPI_HOST: z.string().optional().default(""),
  FALLBACK_RAPIDAPI_ENDPOINT_URL: optionalUrlString,
  FALLBACK_RAPIDAPI_METHOD: z
    .enum(["GET", "POST"])
    .optional()
    .default("GET"),
  FALLBACK_RAPIDAPI_URL_PARAM: z.string().optional().default("url"),
  FALLBACK_RAPIDAPI_TIMEOUT_MS: intString(10000, 2000, 20000),

  // Mock mode toggle (auto-enabled if no RapidAPI credentials exist outside strict prod)
  USE_MOCK_PROVIDER: booleanString(false),

  // Security & Quota Shield
  RATE_LIMIT_MAX_PER_MINUTE: intString(10, 1, 300),
  RATE_LIMIT_HOURLY_BUDGET: intString(120, 10, 50000),
  ALLOWED_ORIGINS: z.string().optional().default(""),
  ENFORCE_ORIGIN_CHECK: booleanString(true),

  // Cache
  CACHE_TTL_SECONDS: intString(300, 10, 3600),
  CACHE_MAX_ENTRIES: intString(250, 10, 5000),

  // Logging
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error"])
    .optional()
    .default("info"),
});

const ClientEnvSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().optional().default("Video Downloader"),
  NEXT_PUBLIC_SITE_URL: z.string().optional().default(""),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema> & {
  allowedOriginsList: string[];
  hasPrimaryRapidApi: boolean;
  hasFallbackRapidApi: boolean;
  effectiveMode: "live" | "mock";
};

export type ClientEnv = z.infer<typeof ClientEnvSchema>;

let cachedServerEnv: ServerEnv | null = null;

function parseOriginList(raw: string): string[] {
  return raw
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);
}

/**
 * Loads and validates server-only environment variables using Zod.
 * Throws if called from a browser runtime to prevent accidental secret leakage.
 */
export function getServerEnv(
  source: NodeJS.ProcessEnv = process.env,
  options?: { bypassCache?: boolean }
): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "getServerEnv() hanya boleh dipanggil di sisi server (Server Runtime)."
    );
  }

  if (cachedServerEnv && !options?.bypassCache && source === process.env) {
    return cachedServerEnv;
  }

  const parsed = ServerEnvSchema.safeParse({
    NODE_ENV: source.NODE_ENV,
    RAPIDAPI_KEY: source.RAPIDAPI_KEY,
    RAPIDAPI_HOST: source.RAPIDAPI_HOST,
    RAPIDAPI_ENDPOINT_URL: source.RAPIDAPI_ENDPOINT_URL,
    RAPIDAPI_METHOD: source.RAPIDAPI_METHOD?.toUpperCase(),
    RAPIDAPI_URL_PARAM: source.RAPIDAPI_URL_PARAM,
    RAPIDAPI_TIMEOUT_MS: source.RAPIDAPI_TIMEOUT_MS,
    FALLBACK_RAPIDAPI_KEY: source.FALLBACK_RAPIDAPI_KEY,
    FALLBACK_RAPIDAPI_HOST: source.FALLBACK_RAPIDAPI_HOST,
    FALLBACK_RAPIDAPI_ENDPOINT_URL: source.FALLBACK_RAPIDAPI_ENDPOINT_URL,
    FALLBACK_RAPIDAPI_METHOD: source.FALLBACK_RAPIDAPI_METHOD?.toUpperCase(),
    FALLBACK_RAPIDAPI_URL_PARAM: source.FALLBACK_RAPIDAPI_URL_PARAM,
    FALLBACK_RAPIDAPI_TIMEOUT_MS: source.FALLBACK_RAPIDAPI_TIMEOUT_MS,
    USE_MOCK_PROVIDER: source.USE_MOCK_PROVIDER,
    RATE_LIMIT_MAX_PER_MINUTE: source.RATE_LIMIT_MAX_PER_MINUTE,
    RATE_LIMIT_HOURLY_BUDGET: source.RATE_LIMIT_HOURLY_BUDGET,
    ALLOWED_ORIGINS: source.ALLOWED_ORIGINS,
    ENFORCE_ORIGIN_CHECK: source.ENFORCE_ORIGIN_CHECK,
    CACHE_TTL_SECONDS: source.CACHE_TTL_SECONDS,
    CACHE_MAX_ENTRIES: source.CACHE_MAX_ENTRIES,
    LOG_LEVEL: source.LOG_LEVEL,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Konfigurasi environment server tidak valid: ${details}`);
  }

  const data = parsed.data;
  const hasPrimaryRapidApi = Boolean(
    data.RAPIDAPI_KEY.trim() &&
      data.RAPIDAPI_HOST.trim() &&
      data.RAPIDAPI_ENDPOINT_URL
  );
  const hasFallbackRapidApi = Boolean(
    data.FALLBACK_RAPIDAPI_KEY.trim() &&
      data.FALLBACK_RAPIDAPI_HOST.trim() &&
      data.FALLBACK_RAPIDAPI_ENDPOINT_URL
  );

  const effectiveMode: "live" | "mock" =
    !data.USE_MOCK_PROVIDER && (hasPrimaryRapidApi || hasFallbackRapidApi)
      ? "live"
      : "mock";

  const result: ServerEnv = {
    ...data,
    allowedOriginsList: parseOriginList(data.ALLOWED_ORIGINS),
    hasPrimaryRapidApi,
    hasFallbackRapidApi,
    effectiveMode,
  };

  if (source === process.env && !options?.bypassCache) {
    cachedServerEnv = result;
  }

  return result;
}

export function resetServerEnvCache(): void {
  cachedServerEnv = null;
}

export function getClientEnv(): ClientEnv {
  return ClientEnvSchema.parse({
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });
}
