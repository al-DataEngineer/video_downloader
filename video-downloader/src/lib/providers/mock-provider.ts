import type { NormalizedMediaResult, PlatformId } from "@/types/media";
import type { MediaProvider, ProviderExtractInput } from "@/lib/providers/types";

const PLATFORM_LABELS: Record<Exclude<PlatformId, "unknown">, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X / Twitter",
  youtube: "YouTube",
};

/**
 * Deterministic mock provider used in local development, automated testing,
 * or demo deployments without burning RapidAPI quota.
 */
export class MockMediaProvider implements MediaProvider {
  public readonly name = "mock-provider";

  public async extract(
    input: ProviderExtractInput
  ): Promise<NormalizedMediaResult> {
    const label = PLATFORM_LABELS[input.platform];
    const encodedHash = encodeURIComponent(
      input.url.slice(-16).replace(/[^a-zA-Z0-9]/g, "") || "demo"
    );

    if (input.requestedFormat === "mp3") {
      return {
        platform: input.platform,
        sourceUrl: input.url,
        title: `[DEMO] Contoh Audio ${label}`,
        author: `@demo_${input.platform}`,
        durationSeconds: 42,
        thumbnailUrl: `https://placehold.co/640x360/0f172a/38bdf8.png?text=${encodeURIComponent(label + " Audio")}`,
        formats: [
          {
            id: "audio-mp3",
            kind: "audio",
            quality: "128kbps",
            label: "Audio Asli (MP3)",
            container: "mp3",
            url: `https://samplelib.com/lib/preview/mp3/sample-3s.mp3?ref=${encodedHash}-mp3`,
            fileSizeBytes: 720_000,
            hasAudio: true,
            isWatermarkFree: true,
            mimeType: "audio/mpeg",
          },
        ],
        provider: this.name,
        cached: false,
        extractedAt: new Date().toISOString(),
      };
    }

    return {
      platform: input.platform,
      sourceUrl: input.url,
      title: `[DEMO] Contoh Video ${label} Beresolusi Tinggi`,
      author: `@demo_${input.platform}`,
      durationSeconds: 42,
      thumbnailUrl: `https://placehold.co/640x360/0f172a/38bdf8.png?text=${encodeURIComponent(label + " Preview")}`,
      formats: [
        {
          id: "video-1080p",
          kind: "video",
          quality: "1080p HD",
          label: "Video 1080p HD · Tanpa Watermark (MP4)",
          container: "mp4",
          url: `https://samplelib.com/lib/preview/mp4/sample-5s.mp4?ref=${encodedHash}-hd`,
          fileSizeBytes: 12_450_000,
          hasAudio: true,
          isWatermarkFree: true,
          mimeType: "video/mp4",
        },
        {
          id: "video-720p",
          kind: "video",
          quality: "720p",
          label: "Video 720p · Cepat & Hemat Kuota (MP4)",
          container: "mp4",
          url: `https://samplelib.com/lib/preview/mp4/sample-5s.mp4?ref=${encodedHash}-sd`,
          fileSizeBytes: 6_180_000,
          hasAudio: true,
          isWatermarkFree: true,
          mimeType: "video/mp4",
        },
        {
          id: "audio-mp3",
          kind: "audio",
          quality: "128kbps",
          label: "Audio Asli 128kbps (MP3)",
          container: "mp3",
          url: `https://samplelib.com/lib/preview/mp3/sample-3s.mp3?ref=${encodedHash}-mp3`,
          fileSizeBytes: 720_000,
          hasAudio: true,
          isWatermarkFree: true,
          mimeType: "audio/mpeg",
        },
      ],
      provider: this.name,
      cached: false,
      extractedAt: new Date().toISOString(),
    };
  }
}
