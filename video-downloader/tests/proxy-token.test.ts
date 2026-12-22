import { describe, expect, it } from "vitest";
import { ErrorCode, isAppError } from "@/lib/errors";
import { signProxyToken, verifyProxyToken } from "@/lib/security/proxy-token";

describe("proxy-token HMAC signing", () => {
  const sampleUrl = "https://cdn.instagram.com/o1/v/t2/sample.mp4?token=abc";

  it("signs and verifies a valid token before expiration", () => {
    const token = signProxyToken(sampleUrl, {
      ttlSeconds: 600,
      nowSeconds: 1_700_000_000,
    });

    const verified = verifyProxyToken(token, { nowSeconds: 1_700_000_300 });
    expect(verified.url).toBe(sampleUrl);
    expect(verified.exp).toBe(1_700_000_600);
  });

  it("rejects tampered payload or signature", () => {
    const token = signProxyToken(sampleUrl, {
      ttlSeconds: 600,
      nowSeconds: 1_700_000_000,
    });
    const [payloadB64, sigB64] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ url: "http://127.0.0.1/secret", exp: 1_700_009_999 })
    ).toString("base64url");

    try {
      verifyProxyToken(`${tamperedPayload}.${sigB64}`, {
        nowSeconds: 1_700_000_100,
      });
      expect.fail("Should have rejected tampered payload");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe(ErrorCode.FORBIDDEN_ORIGIN);
      }
    }

    try {
      verifyProxyToken(`${payloadB64}.invalidsignature`, {
        nowSeconds: 1_700_000_100,
      });
      expect.fail("Should have rejected invalid signature");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe(ErrorCode.FORBIDDEN_ORIGIN);
      }
    }
  });

  it("rejects expired tokens", () => {
    const token = signProxyToken(sampleUrl, {
      ttlSeconds: 60,
      nowSeconds: 1_700_000_000,
    });

    try {
      verifyProxyToken(token, { nowSeconds: 1_700_000_061 });
      expect.fail("Should have rejected expired token");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe(ErrorCode.FORBIDDEN_ORIGIN);
      }
    }
  });

  it("rejects malformed tokens", () => {
    expect(() => verifyProxyToken("")).toThrow();
    expect(() => verifyProxyToken("no-dot-token")).toThrow();
    expect(() => verifyProxyToken("a.b.c")).toThrow();
  });
});
