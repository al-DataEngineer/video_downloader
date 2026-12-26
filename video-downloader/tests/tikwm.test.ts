import { describe, expect, it, vi } from "vitest";
import { TikWmProvider } from "@/lib/providers/tikwm";
import { extractWithProviders, resetCircuitBreakers } from "@/lib/providers/registry";
import type { MediaProvider } from "@/lib/providers/types";
import { isTikTokCdnHost } from "@/lib/security/media-proxy-guard";

describe("TikWmProvider (TikTok multi-variant)", () => {
  it("extracts HD No WM, SD No WM, Watermark, and MP3 with file sizes from TikWM hd=1", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 0,
          msg: "success",
          data: {
            title: "Demo TikTok HD",
            author: { nickname: "dankkprst" },
            duration: 16,
            cover: "https://p16.tiktokcdn-us.com/cover.jpg",
            hdplay: "https://v16-notes.tiktokcdn-us.com/hd.mp4",
            hd_size: 1245484,
            play: "https://v16m.tiktokcdn-us.com/sd.mp4",
            size: 1515493,
            wmplay: "https://api16-normal-useast5.tiktokv.us/aweme/v1/play/?video=1",
            wm_size: 1515493,
            music: "https://v16-ies-music.tiktokcdn-us.com/audio.mp3",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const provider = new TikWmProvider({ fetchImpl: mockFetch });
    const result = await provider.extract({
      url: "https://www.tiktok.com/@dankkprst/video/7722881864897219847",
      platform: "tiktok",
      requestId: "req-1",
    });

    const calledUrl = mockFetch.mock.calls[0]?.[0] as string;
    expect(calledUrl).toContain("hd=1");
    expect(result.provider).toBe("tikwm-tiktok");
    expect(result.formats).toHaveLength(4);
    expect(result.formats[0]?.label).toContain("Video HD · Tanpa Watermark");
    expect(result.formats[0]?.fileSizeBytes).toBe(1245484);
    expect(result.formats[1]?.label).toContain("Video Standar · Tanpa Watermark");
    expect(result.formats[2]?.label).toContain("Dengan Watermark");
    expect(result.formats[3]?.kind).toBe("audio");
    expect(isTikTokCdnHost("api16-normal-useast5.tiktokv.us")).toBe(true);
  });

  it("refines identical TikWM reported sizes using safe HEAD Content-Length probes", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "HEAD") {
        if (url.includes("hd.mp4")) {
          return new Response(null, { status: 200, headers: { "content-length": "5200000" } });
        }
        if (url.includes("sd.mp4")) {
          return new Response(null, { status: 200, headers: { "content-length": "2400000" } });
        }
        return new Response(null, { status: 403 });
      }
      return new Response(
        JSON.stringify({
          code: 0,
          data: {
            title: "Same Size Test",
            hdplay: "https://v16.tiktokcdn-us.com/hd.mp4",
            hd_size: 82500000,
            play: "https://v16.tiktokcdn-us.com/sd.mp4",
            size: 82500000,
            wmplay: "https://v16.tiktokcdn-us.com/wm.mp4",
            wm_size: 82500000,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });

    const provider = new TikWmProvider({ fetchImpl: mockFetch });
    const result = await provider.extract({
      url: "https://www.tiktok.com/@user/video/456",
      platform: "tiktok",
      requestId: "req-head",
    });

    expect(result.formats[0]?.fileSizeBytes).toBe(5200000);
    expect(result.formats[1]?.fileSizeBytes).toBe(2400000);
    // Fallback gracefully to original value when HEAD returns 403
    expect(result.formats[2]?.fileSizeBytes).toBe(82500000);
  });

  it("falls back transparently to RapidAPI when TikWM returns an error", async () => {
    resetCircuitBreakers();
    const failingTikWm = new TikWmProvider({
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response("rate limited", { status: 429 })
      ),
    });
    const mockFallback: MediaProvider = {
      name: "rapidapi-primary",
      extract: async () => ({
        platform: "tiktok",
        sourceUrl: "https://www.tiktok.com/@user/video/123",
        title: "Fallback OK",
        formats: [
          {
            id: "video-1",
            kind: "video",
            quality: "720p",
            label: "720p HD · Tanpa Watermark (MP4)",
            container: "mp4",
            url: "https://v16.tiktokcdn.com/fallback.mp4",
            hasAudio: true,
            isWatermarkFree: true,
          },
        ],
        provider: "rapidapi-primary",
        cached: false,
        extractedAt: new Date().toISOString(),
      }),
    };

    const result = await extractWithProviders(
      {
        url: "https://www.tiktok.com/@user/video/123",
        platform: "tiktok",
        requestId: "req-fb",
      },
      [failingTikWm, mockFallback]
    );

    expect(result.provider).toBe("rapidapi-primary");
    expect(result.title).toBe("Fallback OK");
  });
});

