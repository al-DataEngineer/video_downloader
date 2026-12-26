import { describe, expect, it, vi } from "vitest";
import {
  assertSafeProxyTarget,
  buildUpstreamHeaders,
  fetchWithSafeRedirects,
  isKnownMediaCdnHost,
  isTikTokCdnHost,
} from "../src/lib/security/media-proxy-guard";
import { normalizeRapidApiPayload } from "../src/lib/providers/rapidapi-generic";
import { validateMediaUrl } from "../src/lib/security/url-validator";

describe("All-platform URL validation & CDN proxy guard", () => {
  it("accepts all official link formats across TikTok, YouTube, IG, FB, and X", () => {
    expect(validateMediaUrl("https://vt.tiktok.com/ZS1234567/").platform).toBe("tiktok");
    expect(validateMediaUrl("https://vm.tiktok.com/ZM9876543/").platform).toBe("tiktok");
    expect(validateMediaUrl("https://www.tiktok.com/t/ZP8abcdef/").platform).toBe("tiktok");
    expect(validateMediaUrl("https://www.tiktok.com/@creator/video/7123456789012345678").platform).toBe("tiktok");
    expect(validateMediaUrl("https://www.tiktok.com/@creator/photo/7123456789012345678").platform).toBe("tiktok");

    expect(validateMediaUrl("https://www.youtube.com/watch?v=LXb3EKWsInQ").platform).toBe("youtube");
    expect(validateMediaUrl("https://youtu.be/LXb3EKWsInQ").platform).toBe("youtube");
    expect(validateMediaUrl("https://www.youtube.com/shorts/abcdef12345").platform).toBe("youtube");

    const ig = validateMediaUrl("https://www.instagram.com/reel/CxYZ123/?igsh=abc123");
    expect(ig.platform).toBe("instagram");
    expect(ig.normalizedUrl).not.toContain("igsh=");

    expect(validateMediaUrl("https://www.facebook.com/reel/1234567890").platform).toBe("facebook");
    expect(validateMediaUrl("https://fb.watch/abc123/").platform).toBe("facebook");
    expect(validateMediaUrl("https://www.facebook.com/share/r/xyz123/").platform).toBe("facebook");
    expect(validateMediaUrl("https://www.facebook.com/share/v/xyz123/").platform).toBe("facebook");

    expect(validateMediaUrl("https://x.com/user/status/123456789").platform).toBe("x");
    expect(validateMediaUrl("https://twitter.com/user/status/123456789").platform).toBe("x");
  });

  it("recognizes official CDN hosts across all 5 platforms and assigns proper Referer", () => {
    const cases: Array<[string, string]> = [
      ["https://v16me.tiktokcdn.com/video/tos/test.mp4", "https://www.tiktok.com/"],
      ["https://scontent.cdninstagram.com/v/test.mp4", "https://www.instagram.com/"],
      ["https://video.fbcdn.net/v/test.mp4", "https://www.facebook.com/"],
      ["https://video.twimg.com/ext_tw_video/test.mp4", "https://x.com/"],
      ["https://rr1---sn-test.googlevideo.com/videoplayback", "https://www.youtube.com/"],
    ];
    for (const [url, expectedReferer] of cases) {
      const parsed = assertSafeProxyTarget(url);
      expect(isKnownMediaCdnHost(parsed.hostname)).toBe(true);
      expect(buildUpstreamHeaders(parsed).Referer).toBe(expectedReferer);
    }
  });

  it("returns friendly non-500 error for unsupported TikTok /photo/ slideshow", () => {
    expect(() =>
      normalizeRapidApiPayload(
        { ok: true, data: { title: "Slide foto" } },
        {
          sourceUrl: "https://www.tiktok.com/@creator/photo/7123456789012345678",
          platform: "tiktok",
          providerName: "rapidapi-primary",
        }
      )
    ).toThrowError(/slide foto TikTok/i);
  });

  it("allows official TikTok CDN hosts and blocks SSRF targets", () => {
    const allowedHosts = [
      "https://v16me.tiktokcdn.com/video/tos/test.mp4",
      "https://v16-webapp-prime.tiktok.com/video/tos/test.mp4",
      "https://p16-sign.tiktokcdn-us.com/tos-useast5/test.mp4",
      "https://v19.tiktokcdn-eu.com/video/test.mp4",
      "https://v16.tiktokv.com/video/test.mp4",
      "https://p16.ibyteimg.com/img/test.jpg",
      "https://v16.byteoversea.com/video/test.mp4",
      "https://v16.muscdn.com/video/test.mp4",
    ];
    for (const url of allowedHosts) {
      const parsed = assertSafeProxyTarget(url);
      expect(parsed.protocol).toBe("https:");
      expect(isTikTokCdnHost(parsed.hostname)).toBe(true);
    }

    const blocked = [
      "http://v16me.tiktokcdn.com/video.mp4",
      "https://127.0.0.1/video.mp4",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.5/internal.mp4",
      "https://192.168.1.1/test.mp4",
      "https://localhost/test.mp4",
      "https://user:pass@v16me.tiktokcdn.com/video.mp4",
      "https://v16me.tiktokcdn.com:8080/video.mp4",
    ];
    for (const url of blocked) {
      expect(() => assertSafeProxyTarget(url)).toThrow();
    }
  });

  it("sends browser User-Agent and TikTok Referer for TikTok CDNs", () => {
    const headers = buildUpstreamHeaders(
      new URL("https://v16me.tiktokcdn.com/video/tos/test.mp4")
    );
    expect(headers["User-Agent"]).toContain("Mozilla/5.0");
    expect(headers.Referer).toBe("https://www.tiktok.com/");
  });

  it("follows safe HTTPS 302 redirects between TikTok CDN hosts", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: "https://v16-webapp-prime.tiktokcdn-us.com/final.mp4",
          },
        })
      )
      .mockResolvedValueOnce(
        new Response("fake-mp4-stream", {
          status: 200,
          headers: { "content-type": "video/mp4" },
        })
      );

    const result = await fetchWithSafeRedirects(
      new URL("https://v16me.tiktokcdn.com/start.mp4"),
      { fetchImpl: mockFetch }
    );

    expect(result.response.status).toBe(200);
    expect(result.redirectsFollowed).toBe(1);
    expect(result.finalUrl.hostname).toBe(
      "v16-webapp-prime.tiktokcdn-us.com"
    );
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("blocks malicious 302 redirects to cloud metadata or localhost (anti-SSRF hop)", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: {
          location: "http://169.254.169.254/latest/meta-data/",
        },
      })
    );

    await expect(
      fetchWithSafeRedirects(
        new URL("https://v16me.tiktokcdn.com/start.mp4"),
        { fetchImpl: mockFetch }
      )
    ).rejects.toMatchObject({ status: 400, code: "INVALID_URL" });
  });

  it("maps network fetch failures to 502 PROVIDER_UNAVAILABLE instead of 500", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("fetch failed"));

    await expect(
      fetchWithSafeRedirects(
        new URL("https://v16me.tiktokcdn.com/start.mp4"),
        { fetchImpl: mockFetch }
      )
    ).rejects.toMatchObject({ status: 502, code: "PROVIDER_UNAVAILABLE" });
  });

  it("maps AbortError timeouts to 504 PROVIDER_TIMEOUT", async () => {
    const abortErr = new Error("aborted");
    abortErr.name = "AbortError";
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValueOnce(abortErr);

    await expect(
      fetchWithSafeRedirects(
        new URL("https://v16me.tiktokcdn.com/start.mp4"),
        { fetchImpl: mockFetch }
      )
    ).rejects.toMatchObject({ status: 504, code: "PROVIDER_TIMEOUT" });
  });
});

