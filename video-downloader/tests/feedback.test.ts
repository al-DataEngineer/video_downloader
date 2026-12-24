import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as feedbackPost } from "@/app/api/v1/feedback/route";
import { POST as ackFeedbackPost } from "@/app/api/v1/internal/ack-feedback/route";
import { GET as pendingFeedbackGet } from "@/app/api/v1/internal/pending-feedback/route";

const TEST_SYNC_KEY = "feedback-sync-secret-key-98765";

function makeFeedbackRequest(body: unknown, ip = "198.51.100.10"): Request {
  return new Request("https://downloader.example.com/api/v1/feedback", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-vercel-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("feedback API routes", () => {
  const originalSyncKey = process.env.SYNC_API_KEY;
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.SYNC_API_KEY = TEST_SYNC_KEY;
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    if (originalSyncKey === undefined) {
      delete process.env.SYNC_API_KEY;
    } else {
      process.env.SYNC_API_KEY = originalSyncKey;
    }
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("POST /api/v1/feedback accepts valid feedback payload cleanly without DB", async () => {
    const res = await feedbackPost(
      makeFeedbackRequest({
        category: "Saran Fitur",
        rating: 5,
        name: "Budi",
        message: "Tambahkan dukungan unduh playlist dong!",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true, id: null });
  });

  it("POST /api/v1/feedback silently absorbs honeypot spam with 200 OK", async () => {
    const res = await feedbackPost(
      makeFeedbackRequest(
        {
          category: "Lainnya",
          message: "Buy cheap SEO links right now",
          company: "Spam Corp",
        },
        "198.51.100.99"
      )
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true, id: null });
  });

  it("POST /api/v1/feedback rejects too-short message, invalid category, and out-of-range rating", async () => {
    const bad1 = await feedbackPost(
      makeFeedbackRequest({ category: "Saran Fitur", message: "ok" }, "198.51.100.21")
    );
    expect(bad1.status).toBe(400);

    const bad2 = await feedbackPost(
      makeFeedbackRequest({ category: "Spam", message: "Pesan cukup panjang" }, "198.51.100.22")
    );
    expect(bad2.status).toBe(400);

    const bad3 = await feedbackPost(
      makeFeedbackRequest(
        { category: "Pujian", rating: 6, message: "Keren banget webnya!" },
        "198.51.100.23"
      )
    );
    expect(bad3.status).toBe(400);
  });

  it("GET /api/v1/internal/pending-feedback requires valid SYNC_API_KEY", async () => {
    const reqNoAuth = new Request(
      "https://downloader.example.com/api/v1/internal/pending-feedback"
    );
    expect((await pendingFeedbackGet(reqNoAuth)).status).toBe(401);

    const reqAuth = new Request(
      "https://downloader.example.com/api/v1/internal/pending-feedback",
      { headers: { Authorization: `Bearer ${TEST_SYNC_KEY}` } }
    );
    const res = await pendingFeedbackGet(reqAuth);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, items: [] });
  });

  it("POST /api/v1/internal/ack-feedback requires auth and validates ids", async () => {
    const reqNoAuth = new Request(
      "https://downloader.example.com/api/v1/internal/ack-feedback",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [1, 2] }),
      }
    );
    expect((await ackFeedbackPost(reqNoAuth)).status).toBe(401);

    const reqBad = new Request(
      "https://downloader.example.com/api/v1/internal/ack-feedback",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${TEST_SYNC_KEY}`,
        },
        body: JSON.stringify({ ids: [-1] }),
      }
    );
    expect((await ackFeedbackPost(reqBad)).status).toBe(400);

    const reqOk = new Request(
      "https://downloader.example.com/api/v1/internal/ack-feedback",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${TEST_SYNC_KEY}`,
        },
        body: JSON.stringify({ ids: [1, 2, 3] }),
      }
    );
    const resOk = await ackFeedbackPost(reqOk);
    expect(resOk.status).toBe(200);
    expect(await resOk.json()).toEqual({ ok: true, deleted: 0 });
  });
});

