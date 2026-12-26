import { describe, expect, it } from "vitest";
import { ErrorCode, isAppError } from "@/lib/errors";
import { normalizeRapidApiPayload } from "@/lib/providers/rapidapi-generic";
import { ExtractRequestSchema, RequestedFormatSchema } from "@/types/media";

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

  it("normalizes Instagram /fetch response with thumbnail_url, caption, width/height, and download_url", () => {
    const raw = {
      ok: true,
      id: "DRsmm9UjKfH",
      source: "instagram.com",
      type: "video",
      download_url: "https://scontent-vie1-1.cdninstagram.com/o1/v/t2/f2/sample.mp4",
      width: 716,
      height: 954,
      thumbnail_url: "https://scontent-vie1-1.cdninstagram.com/v/t51/thumb.jpg",
      duration: 46,
      caption: "Ferrari 296 GTS top speed run. #ferrari",
    };

    const result = normalizeRapidApiPayload(raw, {
      sourceUrl: "https://www.instagram.com/p/DRsmm9UjKfH/",
      platform: "instagram",
      providerName: "rapidapi-primary",
    });

    expect(result.platform).toBe("instagram");
    expect(result.title).toBe("Ferrari 296 GTS top speed run. #ferrari");
    expect(result.thumbnailUrl).toBe(
      "https://scontent-vie1-1.cdninstagram.com/v/t51/thumb.jpg"
    );
    expect(result.durationSeconds).toBe(46);
    expect(result.formats).toHaveLength(1);
    expect(result.formats[0]?.kind).toBe("video");
    expect(result.formats[0]?.quality).toBe("716p");
    expect(result.formats[0]?.container).toBe("mp4");
  });

  it("normalizes YouTube /youtube/download response with filename and thumbnails.max", () => {
    const raw = {
      ok: true,
      video_id: "6dG1WWjew8s",
      duration: null,
      filename: "LITVINOV FIT (1080p, h264).mp4",
      download_url: "https://api.fastsaver.io/v1/tunnel?id=bf16a2c3",
      thumbnails: {
        low: "https://i.ytimg.com/vi/6dG1WWjew8s/mqdefault.jpg",
        max: "https://i.ytimg.com/vi/6dG1WWjew8s/maxresdefault.jpg",
      },
    };

    const result = normalizeRapidApiPayload(raw, {
      sourceUrl: "https://www.youtube.com/watch?v=6dG1WWjew8s",
      platform: "youtube",
      providerName: "rapidapi-primary",
    });

    expect(result.platform).toBe("youtube");
    expect(result.title).toBe("LITVINOV FIT (1080p, h264)");
    expect(result.thumbnailUrl).toBe(
      "https://i.ytimg.com/vi/6dG1WWjew8s/maxresdefault.jpg"
    );
    expect(result.durationSeconds).toBeNull();
    expect(result.formats).toHaveLength(1);
    expect(result.formats[0]?.quality).toBe("1080p");
    expect(result.formats[0]?.url).toBe(
      "https://api.fastsaver.io/v1/tunnel?id=bf16a2c3"
    );
  });

  it("extracts native TikTok audio format when music_url is present", () => {
    const raw = {
      ok: true,
      source: "tiktok.com",
      type: "video",
      caption: "Sound viral TikTok",
      download_url: "https://cdn.tiktok.example/video.mp4",
      music_url: "https://cdn.tiktok.example/music.mp3",
      duration: 18,
    };

    const result = normalizeRapidApiPayload(raw, {
      sourceUrl: "https://www.tiktok.com/@creator/video/7777",
      platform: "tiktok",
      providerName: "rapidapi-primary",
    });

    const audio = result.formats.find((f) => f.kind === "audio");
    expect(audio).toBeDefined();
    expect(audio?.container).toBe("mp3");
    expect(audio?.label).toBe("Audio Asli (MP3)");
    expect(audio?.url).toBe("https://cdn.tiktok.example/music.mp3");
  });

  it("normalizes YouTube /youtube/download response in mp3 mode as audio format", () => {
    const raw = {
      ok: true,
      video_id: "6dG1WWjew8s",
      duration: 180,
      filename: "LITVINOV FIT.mp3",
      download_url: "https://api.fastsaver.io/v1/tunnel?id=audio-123",
      thumbnails: {
        max: "https://i.ytimg.com/vi/6dG1WWjew8s/maxresdefault.jpg",
      },
    };

    const result = normalizeRapidApiPayload(raw, {
      sourceUrl: "https://www.youtube.com/watch?v=6dG1WWjew8s",
      platform: "youtube",
      providerName: "rapidapi-primary",
      requestedFormat: "mp3",
    });

    expect(result.formats).toHaveLength(1);
    expect(result.formats[0]?.kind).toBe("audio");
    expect(result.formats[0]?.container).toBe("mp3");
    expect(result.formats[0]?.label).toBe("Audio Asli (MP3)");
    expect(result.title).toBe("LITVINOV FIT");
  });

  it("handles HTTP 200 payload with ok: false gracefully", () => {
    try {
      normalizeRapidApiPayload(
        { ok: false, message: "Video not found" },
        {
          sourceUrl: "https://www.instagram.com/p/invalid/",
          platform: "instagram",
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

  it("handles minimal payload without title, thumbnail, or duration", () => {
    const result = normalizeRapidApiPayload(
      {
        ok: true,
        download_url: "https://cdn.example.com/clip.mp4",
      },
      {
        sourceUrl: "https://x.com/user/status/123",
        platform: "x",
        providerName: "rapidapi-primary",
      }
    );

    expect(result.title).toBe("Video X");
    expect(result.thumbnailUrl).toBeNull();
    expect(result.durationSeconds).toBeNull();
    expect(result.formats).toHaveLength(1);
  });

  it("keeps all unique resolutions sorted highest-to-lowest and groups video_only below audio streams", () => {
    const result = normalizeRapidApiPayload(
      {
        ok: true,
        title: "Multi Quality Sample",
        formats: [
          { url: "https://cdn.example.com/360.mp4", height: 360, ext: "mp4", size: 2_000_000 },
          { url: "https://cdn.example.com/1080-noaudio.mp4", qualityLabel: "1080p", ext: "mp4", video_only: true, size: 20_000_000 },
          { url: "https://cdn.example.com/720.mp4", height: 720, ext: "mp4", size: 8_000_000 },
          { url: "https://cdn.example.com/720-dup.mp4", height: 720, ext: "mp4", size: 8_000_000 },
          { url: "https://cdn.example.com/480.mp4", resolution: "480p", ext: "mp4", size: 4_500_000 },
        ],
      },
      {
        sourceUrl: "https://www.youtube.com/watch?v=multi123",
        platform: "youtube",
        providerName: "rapidapi-primary",
      }
    );

    expect(result.formats).toHaveLength(4);
    expect(result.formats.map((f) => f.quality)).toEqual([
      "720p",
      "480p",
      "360p",
      "1080p",
    ]);
    expect(result.formats[0]?.hasAudio).toBe(true);
    expect(result.formats[3]?.hasAudio).toBe(false);
  });

  it("exposes availableQualities for YouTube video results and validates RequestedFormatSchema strictly", () => {
    const yt = normalizeRapidApiPayload(
      {
        ok: true,
        filename: "Sample (720p).mp4",
        download_url: "https://cdn.example.com/yt-720.mp4",
      },
      {
        sourceUrl: "https://www.youtube.com/watch?v=abc123",
        platform: "youtube",
        providerName: "rapidapi-primary",
        requestedFormat: "720p",
      }
    );

    expect(yt.availableQualities).toEqual([
      "2160p",
      "1440p",
      "1080p",
      "720p",
      "480p",
      "360p",
    ]);

    for (const q of ["2160p", "1440p", "1080p", "720p", "480p", "360p", "mp3"]) {
      expect(RequestedFormatSchema.safeParse(q).success).toBe(true);
    }
    for (const bad of ["4k", "2k", "9999p", "flac", "evil"]) {
      expect(RequestedFormatSchema.safeParse(bad).success).toBe(false);
    }
    expect(
      ExtractRequestSchema.safeParse({
        url: "https://www.youtube.com/watch?v=abc123",
        requestedFormat: "480p",
        extraBadField: true,
      }).success
    ).toBe(false);
  });

  it("normalizes X (Twitter) variants[], skips m3u8, deduplicates by highest bitrate, and sorts 4K -> 2K -> 1080p -> 720p", () => {
    const res = normalizeRapidApiPayload(
      {
        title: "Rocket Launch 4K",
        variants: [
          { url: "https://video.twimg.com/playlist.m3u8", content_type: "application/x-mpegURL" },
          { url: "https://video.twimg.com/720-low.mp4", content_type: "video/mp4", width: 1280, height: 720, bitrate: 832000 },
          { url: "https://video.twimg.com/720-high.mp4", content_type: "video/mp4", width: 1280, height: 720, bitrate: 2176000 },
          { url: "https://video.twimg.com/1080.mp4", content_type: "video/mp4", width: 1920, height: 1080, bitrate: 5000000 },
          { url: "https://video.twimg.com/2160.mp4", content_type: "video/mp4", width: 3840, height: 2160, bitrate: 15000000 },
          { url: "https://video.twimg.com/1440.mp4", content_type: "video/mp4", width: 2560, height: 1440, bitrate: 9000000 },
        ],
      },
      {
        sourceUrl: "https://x.com/spacex/status/999",
        platform: "x",
        providerName: "rapidapi-primary",
      }
    );

    expect(res.formats.map((f) => f.quality)).toEqual(["2160p", "1440p", "1080p", "720p"]);
    expect(res.formats[3]?.url).toBe("https://video.twimg.com/720-high.mp4");
    expect(res.availableQualities).toBeUndefined();
  });

  it("normalizes Facebook flat hd & sd fields without inventing fake 2K/4K options", () => {
    const res = normalizeRapidApiPayload(
      {
        title: "Video FB Publik",
        sd: "https://video.fbcdn.net/v/sd.mp4",
        hd: "https://video.fbcdn.net/v/hd.mp4",
      },
      {
        sourceUrl: "https://www.facebook.com/reel/12345",
        platform: "facebook",
        providerName: "rapidapi-primary",
      }
    );

    expect(res.formats.map((f) => f.quality)).toEqual(["HD", "SD"]);
    expect(res.availableQualities).toBeUndefined();
  });

  it("sorts TikTok No Watermark HD/SD above Watermark variant", () => {
    const res = normalizeRapidApiPayload(
      {
        title: "TikTok Dance",
        wmplay: "https://v16.tiktokcdn.com/wm.mp4",
        play: "https://v16.tiktokcdn.com/sd-nowm.mp4",
        hdplay: "https://v16.tiktokcdn.com/hd-nowm.mp4",
      },
      {
        sourceUrl: "https://www.tiktok.com/@user/video/123",
        platform: "tiktok",
        providerName: "rapidapi-primary",
      }
    );

    expect(res.formats.map((f) => f.url)).toEqual([
      "https://v16.tiktokcdn.com/hd-nowm.mp4",
      "https://v16.tiktokcdn.com/sd-nowm.mp4",
      "https://v16.tiktokcdn.com/wm.mp4",
    ]);
  });
});
