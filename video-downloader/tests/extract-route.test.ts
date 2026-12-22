import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/v1/extract/route";
import { GET } from "@/app/api/v1/health/route";
import { resetSharedMediaCache } from "@/lib/cache/ttl-cache";
import { resetServerEnvCache } from "@/lib/env";
import { resetCircuitBreakers } from "@/lib/providers/registry";
import { resetSharedRateLimiter } from "@/lib/security/rate-limit";

function makeExtractRequest(
  body: unknown,
  headers?: Record<string, string>
): Request {
  return new Request("https://downloader.example.com/api/v1/extract", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-vercel-forwarded-for": "203.0.113.5",
      host: "downloader.example.com",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("/api/v1 routes", () => {
  beforeEach(() => {
    process.env.USE_MOCK_PROVIDER = "true";
    process.env.RATE_LIMIT_MAX_PER_MINUTE = "10";
    process.env.RATE_LIMIT_HOURLY_BUDGET = "100";
    process.env.ENFORCE_ORIGIN_CHECK = "true";
    resetServerEnvCache();
    resetSharedMediaCache();
    resetSharedRateLimiter();
    resetCircuitBreakers();
  });

  it("GET /api/v1/health returns mock status without leaking secrets", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.mode).toBe("mock");
    expect(JSON.stringify(json)).not.toContain("RAPIDAPI_KEY");
  });

  it("POST /api/v1/extract returns normalized media and caches repeated request", async () => {
    const req1 = makeExtractRequest({
      url: "https://www.tiktok.com/@creator/video/1234567890?utm_source=test",
      website: "",
    });
    const res1 = await POST(req1);
    expect(res1.status).toBe(200);
    const body1 = await res1.json();
    expect(body1.ok).toBe(true);
    expect(body1.data.platform).toBe("tiktok");
    expect(body1.meta.cacheStatus).toBe("miss");
    expect(res1.headers.get("X-Cache-Status")).toBe("miss");

    const req2 = makeExtractRequest({
      url: "https://www.tiktok.com/@creator/video/1234567890",
      website: "",
    });
    const res2 = await POST(req2);
    expect(res2.status).toBe(200);
    const body2 = await res2.json();
    expect(body2.meta.cacheStatus).toBe("hit");
    expect(body2.data.cached).toBe(true);
  });

  it("blocks honeypot-triggered bot requests", async () => {
    const req = makeExtractRequest({
      url: "https://www.tiktok.com/@creator/video/1234567890",
      website: "https://spam-bot.example",
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("BOT_DETECTED");
  });

  it("blocks disallowed cross-origin browser requests", async () => {
    const req = makeExtractRequest(
      { url: "https://www.tiktok.com/@creator/video/1234567890" },
      { origin: "https://evil-site.example" }
    );
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN_ORIGIN");
  });

  it("rejects SSRF URLs with 400", async () => {
    const req = makeExtractRequest({
      url: "http://127.0.0.1:8080/internal",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("INVALID_URL");
  });
});
