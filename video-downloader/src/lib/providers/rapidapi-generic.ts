import { AppError, ErrorCode } from "@/lib/errors";
import type {
  MediaFormat,
  NormalizedMediaResult,
  PlatformId,
  RequestedFormat,
} from "@/types/media";
import type { MediaProvider, ProviderExtractInput } from "@/lib/providers/types";

export interface RapidApiProviderConfig {
  name: string;
  apiKey: string;
  host: string;
  endpointUrl: string;
  method: "GET" | "POST";
  urlParam: string;
  timeoutMs: number;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function asString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "");
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return null;
}

function safeHttpUrl(value: unknown): string | null {
  const str = asString(value);
  if (!str) return null;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseDurationSeconds(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    // Some APIs return milliseconds if > 100000
    return raw > 100_000 ? Math.round(raw / 1000) : Math.round(raw);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number.parseFloat(trimmed);
      return n > 100_000 ? Math.round(n / 1000) : Math.round(n);
    }
    // Parse mm:ss or hh:mm:ss
    const parts = trimmed.split(":").map((p) => Number.parseInt(p, 10));
    if (parts.every((n) => Number.isFinite(n) && n >= 0)) {
      if (parts.length === 2) {
        return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
      }
      if (parts.length === 3) {
        return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
      }
    }
  }
  return null;
}

function inferContainer(rawExt: string | null, url: string, kind: "video" | "audio"): string {
  if (rawExt) {
    const cleaned = rawExt.toLowerCase().replace(/^\./, "").replace(/[^a-z0-9]/g, "");
    if (cleaned) return cleaned;
  }
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const match = pathname.match(/\.(mp4|webm|mkv|mov|mp3|m4a|wav|ogg|aac)$/);
    if (match?.[1]) return match[1];
  } catch {
    // Ignore URL parsing issues
  }
  return kind === "audio" ? "mp3" : "mp4";
}

function parseResolutionNumber(rawQuality: string): number {
  const q = rawQuality.toLowerCase();
  const numeric = q.match(/(\d{3,4})p/);
  if (numeric?.[1]) return Number.parseInt(numeric[1], 10);
  if (q.includes("2160") || q.includes("4k") || q.includes("uhd")) return 2160;
  if (q.includes("1440") || q.includes("2k") || q.includes("qhd")) return 1440;
  if (q.includes("1080") || q.includes("fhd") || q.includes("full hd")) return 1080;
  if (q.includes("720") || q.includes("hd") || q.includes("high") || q.includes("best")) return 720;
  if (q.includes("480") || q.includes("sd")) return 480;
  if (q.includes("360") || q.includes("low")) return 360;
  return 0;
}

function formatCanonicalQualityLabel(
  rawQuality: string,
  container: string,
  isWatermarkFree: boolean,
  isWatermarkExplicit: boolean,
  kind: "video" | "audio"
): string {
  const extUpper = container.toUpperCase();
  if (kind === "audio") {
    return `${rawQuality === "HD" ? "Audio Asli" : rawQuality} (${extUpper})`;
  }
  const res = parseResolutionNumber(rawQuality);
  let tier = rawQuality;
  if (res >= 2160) tier = "4K UHD (2160p)";
  else if (res >= 1440) tier = "2K QHD (1440p)";
  else if (res >= 1080) tier = "1080p Full HD";
  else if (res >= 720 && /^720p/i.test(rawQuality)) tier = "720p HD";
  else if (rawQuality.trim().toLowerCase() === "hd") tier = "HD";
  else if (rawQuality.trim().toLowerCase() === "sd") tier = "SD";

  const wmTag = isWatermarkFree
    ? " · Tanpa Watermark"
    : isWatermarkExplicit
      ? " · Watermark"
      : "";
  return `${tier}${wmTag} (${extUpper})`;
}

function qualityScore(format: MediaFormat): number {
  const base = parseResolutionNumber(format.quality);
  // Group: audio-bearing & non-watermarked highest, then video-only, then watermarked lowest
  const audioGroupBonus = format.hasAudio !== false ? 10_000 : 0;
  const watermarkBonus = format.isWatermarkFree
    ? 500
    : /watermark/i.test(format.label) && !/tanpa watermark/i.test(format.label)
      ? -1000
      : 0;
  const mp4Bonus = format.container === "mp4" || format.container === "mp3" ? 20 : 0;
  return audioGroupBonus + watermarkBonus + base + mp4Bonus;
}

function inferKind(rawType: string | null, quality: string, container: string): "video" | "audio" {
  const combined = `${rawType ?? ""} ${quality} ${container}`.toLowerCase();
  if (
    combined.includes("audio") ||
    combined.includes("mp3") ||
    combined.includes("m4a") ||
    combined.includes("aac") ||
    combined.includes("opus") ||
    combined.includes("music")
  ) {
    return "audio";
  }
  return "video";
}

function pushFormat(
  target: MediaFormat[],
  seenUrls: Set<string>,
  seenSignatures: Map<string, { index: number; bitrate: number }>,
  candidate: {
    url: unknown;
    quality?: string | null;
    label?: string | null;
    container?: string | null;
    type?: string | null;
    fileSizeBytes?: number | null;
    hasAudio?: boolean;
    isWatermarkFree?: boolean;
    isWatermarkExplicit?: boolean;
    mimeType?: string;
    bitrate?: number | null;
  }
): void {
  const url = safeHttpUrl(candidate.url);
  if (!url || seenUrls.has(url)) return;
  // Skip non-downloadable HLS/DASH playlists (.m3u8 / .mpd)
  if (/\.(m3u8|mpd)(\?|$)/i.test(url)) return;
  if (candidate.mimeType && /mpegurl|dash\+xml/i.test(candidate.mimeType)) return;

  const rawQuality = candidate.quality?.trim() || "HD";
  const tentativeContainer = candidate.container?.trim() || "";
  const kind = inferKind(candidate.type ?? null, rawQuality, tentativeContainer);
  const container = inferContainer(candidate.container ?? null, url, kind);
  const hasAudio = candidate.hasAudio ?? true;
  const fileSizeBytes = candidate.fileSizeBytes ?? null;
  const isWatermarkFree = candidate.isWatermarkFree ?? false;
  const isWatermarkExplicit = candidate.isWatermarkExplicit ?? false;
  const bitrate = candidate.bitrate ?? 0;

  const label =
    candidate.label?.trim() ||
    formatCanonicalQualityLabel(
      rawQuality,
      container,
      isWatermarkFree,
      isWatermarkExplicit,
      kind
    );

  // Deduplicate exact duplicate resolution options; keep higher bitrate if duplicate
  const signature = `${kind}|${rawQuality.toLowerCase()}|${container}|${hasAudio}|${isWatermarkFree}|${isWatermarkExplicit}`;
  const existing = seenSignatures.get(signature);
  if (existing) {
    if (bitrate > existing.bitrate) {
      const prev = target[existing.index];
      if (prev) {
        seenUrls.delete(prev.url);
        seenUrls.add(url);
        target[existing.index] = {
          ...prev,
          url,
          fileSizeBytes: fileSizeBytes ?? prev.fileSizeBytes,
          mimeType: candidate.mimeType ?? prev.mimeType,
        };
        seenSignatures.set(signature, { index: existing.index, bitrate });
      }
    }
    return;
  }

  seenUrls.add(url);
  seenSignatures.set(signature, { index: target.length, bitrate });
  target.push({
    id: `${kind}-${target.length + 1}`,
    kind,
    quality: rawQuality,
    label,
    container,
    url,
    fileSizeBytes,
    hasAudio,
    isWatermarkFree,
    mimeType:
      candidate.mimeType ?? (kind === "audio" ? `audio/${container}` : `video/${container}`),
  });
}

function parseGenericFormatArray(
  list: unknown[],
  formats: MediaFormat[],
  seenUrls: Set<string>,
  seenSignatures: Map<string, { index: number; bitrate: number }>
): void {
  for (const item of list) {
    if (!isRecord(item)) continue;
    const url =
      item.url ?? item.link ?? item.downloadUrl ?? item.download_url ?? item.src;
    const heightNum = asNumber(item.height);
    const widthNum = asNumber(item.width);
    const bitrate = asNumber(item.bitrate);
    const inferredDimQuality =
      heightNum && heightNum >= 144
        ? `${Math.round(widthNum && widthNum > 0 ? Math.min(heightNum, widthNum) : heightNum)}p`
        : null;
    const quality =
      asString(item.qualityLabel) ??
      asString(item.quality_label) ??
      asString(item.quality) ??
      asString(item.resolution) ??
      inferredDimQuality ??
      asString(item.format) ??
      asString(item.label) ??
      "HD";
    const type = asString(item.type) ?? asString(item.mimeType) ?? asString(item.mime_type) ?? asString(item.content_type);
    const container =
      asString(item.extension) ??
      asString(item.ext) ??
      asString(item.container);
    const size =
      asNumber(item.data_size) ??
      asNumber(item.sizeBytes) ??
      asNumber(item.size_bytes) ??
      asNumber(item.contentLength) ??
      asNumber(item.size);
    const isWatermarkFree =
      typeof item.no_watermark === "boolean"
        ? item.no_watermark
        : /no[\s_-]?watermark|clean/i.test(quality);
    const isWatermarkExplicit =
      !isWatermarkFree && /watermark/i.test(quality);
    const isVideoOnly =
      item.video_only === true ||
      item.videoOnly === true ||
      item.hasAudio === false ||
      item.has_audio === false ||
      item.audioAvailable === false ||
      item.audio === false ||
      asString(item.acodec)?.toLowerCase() === "none";
    const hasAudio = !isVideoOnly;

    pushFormat(formats, seenUrls, seenSignatures, {
      url,
      quality,
      container,
      type,
      fileSizeBytes: size !== null ? Math.round(size) : null,
      hasAudio,
      isWatermarkFree,
      isWatermarkExplicit,
      bitrate,
      mimeType:
        asString(item.mimeType) ??
        asString(item.mime_type) ??
        asString(item.content_type) ??
        undefined,
    });
  }
}

/**
 * Normalizes diverse RapidAPI video downloader JSON responses into a single clean contract.
 */
export function normalizeRapidApiPayload(
  rawPayload: unknown,
  context: {
    sourceUrl: string;
    platform: Exclude<PlatformId, "unknown">;
    providerName: string;
    requestedFormat?: RequestedFormat;
  }
): NormalizedMediaResult {
  if (!isRecord(rawPayload)) {
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
      message: "Respons dari layanan sumber tidak sesuai format.",
    });
  }

  // Unwrap common { data: { ... } } or { result: { ... } } envelopes
  const envelope = isRecord(rawPayload.data)
    ? rawPayload.data
    : isRecord(rawPayload.result)
      ? rawPayload.result
      : rawPayload;

  // Detect explicit error flags in HTTP 200 payloads (common on RapidAPI)
  const errorFlag =
    rawPayload.error === true ||
    envelope.error === true ||
    rawPayload.ok === false ||
    envelope.ok === false;
  const rawCode = rawPayload.code;
  const codeField =
    typeof rawCode === "number" && Number.isFinite(rawCode)
      ? rawCode
      : typeof rawCode === "string" && /^-?\d+$/.test(rawCode.trim())
        ? Number.parseInt(rawCode.trim(), 10)
        : null;
  if (errorFlag || (codeField !== null && codeField !== 0 && codeField !== 200)) {
    const apiMsg = (
      asString(rawPayload.msg) ??
      asString(rawPayload.message) ??
      asString(envelope.message) ??
      ""
    ).toLowerCase();

    if (
      apiMsg.includes("not found") ||
      apiMsg.includes("private") ||
      apiMsg.includes("unavailable") ||
      apiMsg.includes("deleted")
    ) {
      throw new AppError(ErrorCode.MEDIA_NOT_FOUND);
    }
    throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE);
  }

  const rawFilename = asString(envelope.filename);
  const cleanedFilenameTitle = rawFilename
    ? rawFilename.replace(/\.(mp4|webm|mkv|mov|mp3|m4a)$/i, "").trim()
    : null;

  const title =
    asString(envelope.title) ??
    asString(envelope.desc) ??
    asString(envelope.caption) ??
    asString(envelope.description) ??
    cleanedFilenameTitle ??
    `Video ${context.platform.toUpperCase()}`;

  const author =
    asString(envelope.author) ??
    (isRecord(envelope.author)
      ? asString(envelope.author.nickname) ?? asString(envelope.author.unique_id)
      : null) ??
    asString(envelope.username) ??
    asString(envelope.channel) ??
    null;

  const thumbnailsObj = isRecord(envelope.thumbnails) ? envelope.thumbnails : null;
  const thumbnailUrl =
    safeHttpUrl(envelope.thumbnail) ??
    safeHttpUrl(envelope.thumbnail_url) ??
    (thumbnailsObj
      ? safeHttpUrl(thumbnailsObj.max) ??
        safeHttpUrl(thumbnailsObj.high) ??
        safeHttpUrl(thumbnailsObj.medium) ??
        safeHttpUrl(thumbnailsObj.low)
      : null) ??
    safeHttpUrl(envelope.cover) ??
    safeHttpUrl(envelope.origin_cover) ??
    safeHttpUrl(envelope.picture) ??
    safeHttpUrl(envelope.thumb) ??
    null;

  const durationSeconds = parseDurationSeconds(
    envelope.duration ?? envelope.lengthSeconds ?? envelope.duration_seconds
  );

  const formats: MediaFormat[] = [];
  const seenUrls = new Set<string>();
  const seenSignatures = new Map<string, { index: number; bitrate: number }>();

  // Shape 1: Array-based formats (medias / formats / links / variants / qualities / video_urls / items)
  const arrayCandidates = [
    envelope.medias,
    envelope.formats,
    envelope.links,
    envelope.variants,
    envelope.qualities,
    envelope.video_urls,
    envelope.video,
    envelope.audio,
    envelope.items,
  ];
  for (const list of arrayCandidates) {
    if (Array.isArray(list)) {
      parseGenericFormatArray(list, formats, seenUrls, seenSignatures);
    }
  }

  // Shape 2: Facebook / TikTok flat HD & SD quality fields
  const hdCandidate =
    envelope.hd ?? envelope.hd_url ?? envelope.video_hd ?? envelope.hd_no_watermark;
  if (hdCandidate) {
    pushFormat(formats, seenUrls, seenSignatures, {
      url: hdCandidate,
      quality: "HD",
      label: "Video HD (MP4)",
      container: "mp4",
      type: "video",
      hasAudio: true,
      isWatermarkFree: Boolean(envelope.hd_no_watermark),
    });
  }
  const sdCandidate =
    envelope.sd ?? envelope.sd_url ?? envelope.video_sd ?? envelope.sd_no_watermark;
  if (sdCandidate) {
    pushFormat(formats, seenUrls, seenSignatures, {
      url: sdCandidate,
      quality: "SD",
      label: "Video SD (MP4)",
      container: "mp4",
      type: "video",
      hasAudio: true,
      isWatermarkFree: Boolean(envelope.sd_no_watermark),
    });
  }

  // Shape 3: TikWM / flat single-video fields (label jujur tanpa mengarang angka piksel)
  if (envelope.hdplay) {
    pushFormat(formats, seenUrls, seenSignatures, {
      url: envelope.hdplay,
      quality: "HD",
      label: "Video HD · Tanpa Watermark (MP4)",
      container: "mp4",
      type: "video",
      fileSizeBytes: asNumber(envelope.hd_size) ? Math.round(asNumber(envelope.hd_size)!) : null,
      isWatermarkFree: true,
      hasAudio: true,
    });
  }
  if (envelope.play) {
    pushFormat(formats, seenUrls, seenSignatures, {
      url: envelope.play,
      quality: "SD",
      label: "Video Standar · Tanpa Watermark (MP4)",
      container: "mp4",
      type: "video",
      fileSizeBytes: asNumber(envelope.size) ? Math.round(asNumber(envelope.size)!) : null,
      isWatermarkFree: true,
      hasAudio: true,
    });
  }
  if (envelope.wmplay) {
    pushFormat(formats, seenUrls, seenSignatures, {
      url: envelope.wmplay,
      quality: "WM",
      label: "Video · Dengan Watermark (MP4)",
      container: "mp4",
      type: "video",
      fileSizeBytes: asNumber(envelope.wm_size) ? Math.round(asNumber(envelope.wm_size)!) : null,
      isWatermarkFree: false,
      isWatermarkExplicit: true,
      hasAudio: true,
    });
  }
  const musicCandidate =
    envelope.music ?? envelope.music_url ?? envelope.audio_url;
  if (musicCandidate) {
    pushFormat(formats, seenUrls, seenSignatures, {
      url: musicCandidate,
      quality: "128kbps",
      label: "Audio Asli (MP3)",
      container: "mp3",
      type: "audio",
      hasAudio: true,
    });
  }
  if (envelope.download_url || envelope.video_url) {
    const flatUrl = safeHttpUrl(envelope.download_url ?? envelope.video_url) ?? "";
    const rawFlatType = asString(envelope.type);
    const isAudioByFilename = Boolean(rawFilename && /\.(mp3|m4a|aac|opus|wav)$/i.test(rawFilename));
    const isAudioByUrl = /\.(mp3|m4a|aac|opus|wav)(\?|$)/i.test(flatUrl);
    const isAudioRequest = context.requestedFormat === "mp3";
    const flatKind =
      isAudioRequest ||
      isAudioByFilename ||
      isAudioByUrl ||
      (rawFlatType && /audio|mp3|m4a/i.test(rawFlatType))
        ? "audio"
        : "video";

    const filenameQualityMatch = rawFilename?.match(/\b(\d{3,4}p)\b/i);
    const widthNum = asNumber(envelope.width);
    const heightNum = asNumber(envelope.height);
    const resolvedQuality =
      flatKind === "audio"
        ? "128kbps"
        : filenameQualityMatch?.[1]
          ? filenameQualityMatch[1]
          : widthNum && heightNum
            ? `${Math.round(Math.min(widthNum, heightNum))}p`
            : "HD";
    const flatContainer =
      flatKind === "audio"
        ? inferContainer(isAudioRequest ? "mp3" : null, flatUrl, "audio")
        : inferContainer(null, flatUrl, "video");

    pushFormat(formats, seenUrls, seenSignatures, {
      url: envelope.download_url ?? envelope.video_url,
      quality: resolvedQuality,
      label:
        flatKind === "audio"
          ? `Audio Asli (${flatContainer.toUpperCase()})`
          : undefined,
      container: flatContainer,
      type: flatKind,
      hasAudio: true,
      isWatermarkFree: true,
    });
  }

  if (formats.length === 0) {
    if (
      context.platform === "tiktok" &&
      /\/photo\/\d+/i.test(context.sourceUrl)
    ) {
      throw new AppError(ErrorCode.NO_FORMATS_AVAILABLE, {
        message:
          "Postingan slide foto TikTok saat ini belum didukung sebagai video MP4. Silakan gunakan tautan video TikTok.",
      });
    }
    throw new AppError(ErrorCode.NO_FORMATS_AVAILABLE);
  }

  const videos = formats
    .filter((f) => f.kind === "video")
    .sort((a, b) => qualityScore(b) - qualityScore(a));
  const audios = formats
    .filter((f) => f.kind === "audio")
    .sort((a, b) => qualityScore(b) - qualityScore(a));

  const availableQualities =
    context.platform === "youtube" && context.requestedFormat !== "mp3"
      ? ["2160p", "1440p", "1080p", "720p", "480p", "360p"]
      : undefined;

  return {
    platform: context.platform,
    sourceUrl: context.sourceUrl,
    title: title.slice(0, 220),
    author: author ? author.slice(0, 120) : null,
    durationSeconds,
    thumbnailUrl,
    formats: [...videos, ...audios],
    ...(availableQualities ? { availableQualities } : {}),
    provider: context.providerName,
    cached: false,
    extractedAt: new Date().toISOString(),
  };
}

export class RapidApiGenericProvider implements MediaProvider {
  public readonly name: string;
  private readonly config: RapidApiProviderConfig;

  constructor(config: RapidApiProviderConfig) {
    this.name = config.name;
    this.config = config;
  }

  public async extract(input: ProviderExtractInput): Promise<NormalizedMediaResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    const onExternalAbort = () => controller.abort();
    input.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      let requestUrl = this.config.endpointUrl;
      let effectiveMethod = this.config.method;
      let postBody: Record<string, string> = {
        [this.config.urlParam]: input.url,
      };

      // Multi-platform endpoint routing for instagram-downloader-download-instagram-videos-stories1
      if (
        input.platform === "youtube" &&
        this.config.host.toLowerCase() ===
          "instagram-downloader-download-instagram-videos-stories1.p.rapidapi.com" &&
        /\/fetch\/?$/i.test(this.config.endpointUrl)
      ) {
        requestUrl = this.config.endpointUrl.replace(
          /\/fetch\/?$/i,
          "/youtube/download"
        );
        effectiveMethod = "POST";
        postBody = {
          url: input.url,
          format: input.requestedFormat ?? "1080p",
        };
      }

      const headers: Record<string, string> = {
        "X-RapidAPI-Key": this.config.apiKey,
        "X-RapidAPI-Host": this.config.host,
        Accept: "application/json",
      };

      const init: RequestInit = {
        method: effectiveMethod,
        headers,
        signal: controller.signal,
        cache: "no-store",
      };

      if (effectiveMethod === "GET") {
        const parsed = new URL(requestUrl);
        parsed.searchParams.set(this.config.urlParam, input.url);
        requestUrl = parsed.toString();
      } else {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(postBody);
      }

      const response = await fetch(requestUrl, init);

      if (response.status === 401 || response.status === 403) {
        throw new AppError(ErrorCode.PROVIDER_AUTH_ERROR, {
          details: { provider: this.name, status: response.status },
        });
      }
      if (response.status === 404) {
        throw new AppError(ErrorCode.MEDIA_NOT_FOUND, {
          details: { provider: this.name, status: response.status },
        });
      }
      if (response.status === 429) {
        const retryAfterRaw = response.headers.get("retry-after");
        const retryAfterSeconds = retryAfterRaw
          ? Number.parseInt(retryAfterRaw, 10)
          : undefined;
        throw new AppError(ErrorCode.PROVIDER_RATE_LIMITED, {
          retryAfterSeconds:
            retryAfterSeconds && Number.isFinite(retryAfterSeconds)
              ? retryAfterSeconds
              : 15,
          details: { provider: this.name, status: 429 },
        });
      }
      if (!response.ok) {
        throw new AppError(ErrorCode.PROVIDER_UNAVAILABLE, {
          details: { provider: this.name, status: response.status },
        });
      }

      const payload: unknown = await response.json();
      return normalizeRapidApiPayload(payload, {
        sourceUrl: input.url,
        platform: input.platform,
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
