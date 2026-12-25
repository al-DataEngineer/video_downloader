import { describe, expect, it, vi } from "vitest";
import {
  assertSafeProxyTarget,
  buildUpstreamHeaders,
  fetchWithSafeRedirects,
  isTikTokCdnHost,
} from "../src/lib/security/media-proxy-guard";
import { validateMediaUrl } from "../src/lib/security/url-validator";

describe("TikTok URL validation & CDN proxy guard", () => {
  it("accepts all official TikTok link formats", () => {
    expect(
      validateMediaUrl("https://vt.tiktok.com/ZS1234567/").platform
    ).toBe("tiktok");
    expect(
      validateMediaUrl("https://vm.tiktok.com/ZM9876543/").platform
    ).toBe("tiktok");
    expect(
      validateMediaUrl("https://www.tiktok.com/t/ZP8abcdef/").platform
    ).toBe("tiktok");
    expect(
      validateMediaUrl("https://www.tiktok.com/@creator/video/7123456789012345678")
        .platform
    ).toBe("tiktok");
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

