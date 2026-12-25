import { z } from "zod";

export const PlatformIdSchema = z.enum([
  "tiktok",
  "instagram",
  "facebook",
  "x",
  "youtube",
  "unknown",
]);
export type PlatformId = z.infer<typeof PlatformIdSchema>;

export const FormatKindSchema = z.enum(["video", "audio"]);
export type FormatKind = z.infer<typeof FormatKindSchema>;

export const RequestedFormatSchema = z.enum([
  "2160p",
  "1440p",
  "1080p",
  "720p",
  "480p",
  "360p",
  "mp3",
]);
export type RequestedFormat = z.infer<typeof RequestedFormatSchema>;

export const MediaFormatSchema = z.object({
  id: z.string().min(1),
  kind: FormatKindSchema,
  quality: z.string().min(1),
  label: z.string().min(1),
  container: z.string().min(1),
  url: z.string().url(),
  fileSizeBytes: z.number().int().nonnegative().nullable().optional(),
  hasAudio: z.boolean().optional(),
  isWatermarkFree: z.boolean().optional(),
  mimeType: z.string().optional(),
  audioProxyToken: z.string().optional(),
});
export type MediaFormat = z.infer<typeof MediaFormatSchema>;

export const NormalizedMediaResultSchema = z.object({
  platform: PlatformIdSchema,
  sourceUrl: z.string().url(),
  title: z.string().min(1),
  author: z.string().nullable().optional(),
  durationSeconds: z.number().nonnegative().nullable().optional(),
  thumbnailUrl: z.string().url().nullable().optional(),
  formats: z.array(MediaFormatSchema).min(1),
  availableQualities: z.array(z.string()).optional(),
  provider: z.string().min(1),
  cached: z.boolean().default(false),
  extractedAt: z.string().datetime(),
});
export type NormalizedMediaResult = z.infer<typeof NormalizedMediaResultSchema>;

export const ExtractRequestSchema = z
  .object({
    url: z
      .string({ required_error: "URL wajib diisi." })
      .trim()
      .min(8, "URL terlalu pendek.")
      .max(2048, "URL terlalu panjang."),
    /**
     * Honeypot field: must stay empty for real users.
     * Automated bots that blindly fill every input field will be silently rejected.
     */
    website: z.string().max(200).optional().default(""),
    /**
     * Optional format selector (primarily used for YouTube on-demand MP3 or 720p/1080p).
     */
    requestedFormat: RequestedFormatSchema.optional(),
  })
  .strict();
export type ExtractRequest = z.infer<typeof ExtractRequestSchema>;

export const ExtractErrorPayloadSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean(),
    retryAfterSeconds: z.number().int().positive().optional(),
    requestId: z.string(),
  }),
});
export type ExtractErrorPayload = z.infer<typeof ExtractErrorPayloadSchema>;

export const ExtractSuccessPayloadSchema = z.object({
  ok: z.literal(true),
  data: NormalizedMediaResultSchema,
  meta: z.object({
    requestId: z.string(),
    durationMs: z.number().nonnegative(),
    cacheStatus: z.enum(["hit", "coalesced", "miss"]),
    rateLimit: z.object({
      remaining: z.number().int().nonnegative(),
      limit: z.number().int().positive(),
      resetAt: z.string().datetime(),
    }),
  }),
});
export type ExtractSuccessPayload = z.infer<typeof ExtractSuccessPayloadSchema>;

export type ExtractResponsePayload =
  | ExtractSuccessPayload
  | ExtractErrorPayload;

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  service: z.string(),
  version: z.string(),
  mode: z.enum(["live", "mock"]),
  timestamp: z.string().datetime(),
  providers: z.object({
    primary: z.object({
      configured: z.boolean(),
      name: z.string(),
      method: z.enum(["GET", "POST"]),
    }),
    fallback: z.object({
      configured: z.boolean(),
      name: z.string().nullable(),
    }),
    mockEnabled: z.boolean(),
  }),
  limits: z.object({
    requestsPerMinute: z.number().int().positive(),
    hourlyBudget: z.number().int().positive(),
    cacheTtlSeconds: z.number().int().positive(),
  }),
  cache: z.object({
    entries: z.number().int().nonnegative(),
    maxEntries: z.number().int().positive(),
    inFlight: z.number().int().nonnegative(),
  }),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
