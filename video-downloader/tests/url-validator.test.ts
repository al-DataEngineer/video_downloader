import { describe, expect, it } from "vitest";
import { ErrorCode, isAppError } from "@/lib/errors";
import { validateMediaUrl } from "@/lib/security/url-validator";

describe("validateMediaUrl", () => {
  it("accepts supported platforms and strips tracking parameters", () => {
    const result = validateMediaUrl(
      "https://www.tiktok.com/@creator/video/1234567890?is_from_webapp=1&utm_source=copy&fbclid=abc#section"
    );
    expect(result.platform).toBe("tiktok");
    expect(result.normalizedUrl).toBe(
      "https://www.tiktok.com/@creator/video/1234567890"
    );
  });

  it("preserves functional query parameters like YouTube v", () => {
    const result = validateMediaUrl(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking123&utm_medium=social"
    );
    expect(result.platform).toBe("youtube");
    expect(result.normalizedUrl).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    );
  });

  it("detects instagram, facebook, and x links", () => {
    expect(
      validateMediaUrl("https://www.instagram.com/reel/CxYZ123/?igsh=abc").platform
    ).toBe("instagram");
    expect(
      validateMediaUrl("https://www.instagram.com/p/DRsmm9UjKfH/").platform
    ).toBe("instagram");
    expect(validateMediaUrl("https://fb.watch/abcd1234/").platform).toBe("facebook");
    expect(
      validateMediaUrl("https://www.facebook.com/watch/?v=123456789").platform
    ).toBe("facebook");
    expect(
      validateMediaUrl("https://x.com/user/status/987654321?s=20").platform
    ).toBe("x");
    expect(
      validateMediaUrl("https://twitter.com/user/status/987654321").platform
    ).toBe("x");
    expect(
      validateMediaUrl("https://vt.tiktok.com/ZS1234567/").platform
    ).toBe("tiktok");
    expect(
      validateMediaUrl("https://www.youtube.com/shorts/abcDEF12345").platform
    ).toBe("youtube");
  });

  it("rejects empty, malformed, and non-video URLs", () => {
    expect(() => validateMediaUrl("")).toThrow();
    expect(() => validateMediaUrl("   ")).toThrow();
    expect(() => validateMediaUrl("bukan-url")).toThrow();
    expect(() => validateMediaUrl("https://google.com/search?q=video")).toThrow();
  });

  it("upgrades http to https for canonical URL", () => {
    const result = validateMediaUrl("http://youtu.be/dQw4w9WgXcQ");
    expect(result.normalizedUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
  });

  it("blocks SSRF attempts targeting localhost, private IPs, metadata, and numeric IPs", () => {
    const unsafeUrls = [
      "http://localhost:3000/api",
      "http://127.0.0.1/secret",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.5/internal",
      "http://192.168.1.1/admin",
      "http://172.16.0.10/status",
      "http://[::1]/loopback",
      "http://2130706433/",
      "http://0x7f000001/",
      "https://metadata.google.internal/computeMetadata/v1/",
    ];

    for (const url of unsafeUrls) {
      expect(() => validateMediaUrl(url), `Should block ${url}`).toThrow();
    }
  });

  it("blocks non-http protocols, credentials, and custom ports", () => {
    expect(() => validateMediaUrl("javascript:alert(1)")).toThrow();
    expect(() => validateMediaUrl("file:///etc/passwd")).toThrow();
    expect(() =>
      validateMediaUrl("https://user:pass@www.tiktok.com/@a/video/1")
    ).toThrow();
    expect(() =>
      validateMediaUrl("https://www.tiktok.com:8443/@a/video/1")
    ).toThrow();
  });

  it("rejects unsupported domains with UNSUPPORTED_PLATFORM error", () => {
    try {
      validateMediaUrl("https://example.com/video.mp4");
      expect.fail("Should have thrown");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe(ErrorCode.UNSUPPORTED_PLATFORM);
      }
    }
  });
});
