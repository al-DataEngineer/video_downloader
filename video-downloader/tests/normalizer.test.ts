import { describe, expect, it } from "vitest";
import { ErrorCode, isAppError } from "@/lib/errors";
import { normalizeRapidApiPayload } from "@/lib/providers/rapidapi-generic";

describe("normalizeRapidApiPayload", () => {
  it("normalizes Social Download All in One style medias[] payload", () => {
    const raw = {
      title: "Tutorial Next.js Cepat",
      author: "dev_id",
      duration: "01:35",
      thumbnail: "https://cdn.example.com/thumb.jpg",
      medias: [
        {
          url: "https://cdn.example.com/video-sd.mp4",
          quality: "480p",
          extension: "mp4",
          type: "video",
          data_size: 2_000_000,
        },
        {
          url: "https://cdn.example.com/video-hd.mp4",
          quality: "1080p no watermark",
          extension: "mp4",
          type: "video",
          data_size: 8_500_000,
        },
        {
          url: "https://cdn.example.com/audio.mp3",
          quality: "128kbps",
          extension: "mp3",
          type: "audio",
          data_size: 512_000,
        },
      ],
    };

    const result = normalizeRapidApiPayload(raw, {
      sourceUrl: "https://www.tiktok.com/@dev_id/video/12345",
      platform: "tiktok",
      providerName: "rapidapi-primary",
    });

    expect(result.title).toBe("Tutorial Next.js Cepat");
    expect(result.author).toBe("dev_id");
    expect(result.durationSeconds).toBe(95);
    expect(result.formats).toHaveLength(3);
    // Highest watermark-free quality should be sorted first
    expect(result.formats[0]?.url).toBe("https://cdn.example.com/video-hd.mp4");
    expect(result.formats[2]?.kind).toBe("audio");
  });

  it("normalizes TikWM nested data envelope payload", () => {
    const raw = {
      code: 0,
      data: {
        title: "Video Kucing Lucu",
        author: { nickname: "CatLover" },
        duration: 24,
        cover: "https://p16.tiktokcdn.com/cover.jpg",
        hdplay: "https://v16.tiktokcdn.com/hd.mp4",
        hd_size: 5_000_000,
        play: "https://v16.tiktokcdn.com/sd.mp4",
        music: "https://sf16.tiktokcdn.com/sound.mp3",
      },
    };

    const result = normalizeRapidApiPayload(raw, {
      sourceUrl: "https://www.tiktok.com/@cat/video/999",
      platform: "tiktok",
      providerName: "rapidapi-primary",
    });

    expect(result.author).toBe("CatLover");
    expect(result.durationSeconds).toBe(24);
    expect(result.formats.some((f) => f.kind === "video" && f.isWatermarkFree)).toBe(true);
    expect(result.formats.some((f) => f.kind === "audio")).toBe(true);
  });

  it("drops unsafe javascript: URLs and throws NO_FORMATS_AVAILABLE when none remain", () => {
    const raw = {
      title: "Unsafe",
      medias: [{ url: "javascript:alert(1)", quality: "HD", type: "video" }],
    };

    try {
      normalizeRapidApiPayload(raw, {
        sourceUrl: "https://www.instagram.com/reel/abc/",
        platform: "instagram",
        providerName: "rapidapi-primary",
      });
      expect.fail("Should have thrown");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe(ErrorCode.NO_FORMATS_AVAILABLE);
      }
    }
  });

  it("maps HTTP-200 error flag mentioning private video to MEDIA_NOT_FOUND", () => {
    try {
      normalizeRapidApiPayload(
        { code: -1, msg: "Video is private or deleted" },
        {
          sourceUrl: "https://www.tiktok.com/@x/video/1",
          platform: "tiktok",
          providerName: "rapidapi-primary",
        }
      );
      expect.fail("Should have thrown");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe(ErrorCode.MEDIA_NOT_FOUND);
      }
    }
  });
});
