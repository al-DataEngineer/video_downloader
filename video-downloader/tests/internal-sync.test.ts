import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as ackLogsPost } from "@/app/api/v1/internal/ack-logs/route";
import {
  DELETE as pendingLogsDelete,
  GET as pendingLogsGet,
} from "@/app/api/v1/internal/pending-logs/route";
import {
  deleteLogsByIds,
  fetchPendingLogs,
  insertDownloadLog,
  normalizeDatabaseUrl,
} from "@/lib/db/neon";
import { verifyBearerToken } from "@/lib/security/sync-auth";

const TEST_SYNC_KEY = "super-secret-sync-key-12345";

function makePendingRequest(headers?: Record<string, string>): Request {
  return new Request(
    "https://downloader.example.com/api/v1/internal/pending-logs",
    {
      method: "GET",
      headers,
    }
  );
}

function makeAckRequest(
  rawBody: string,
  headers?: Record<string, string>
): Request {
  return new Request(
    "https://downloader.example.com/api/v1/internal/ack-logs",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: rawBody,
    }
  );
}

describe("internal sync bearer auth helper", () => {
  it("accepts exact matching Bearer token", () => {
    expect(verifyBearerToken(`Bearer ${TEST_SYNC_KEY}`, TEST_SYNC_KEY)).toBe(
      true
    );
    expect(verifyBearerToken(`bearer ${TEST_SYNC_KEY}`, TEST_SYNC_KEY)).toBe(
      true
    );
  });

  it("rejects wrong token of same or different length", () => {
    expect(verifyBearerToken("Bearer wrong-key", TEST_SYNC_KEY)).toBe(false);
    expect(
      verifyBearerToken("Bearer super-secret-sync-key-12346", TEST_SYNC_KEY)
    ).toBe(false);
  });

  it("rejects missing, empty, or malformed headers and unset secret", () => {
    expect(verifyBearerToken(null, TEST_SYNC_KEY)).toBe(false);
    expect(verifyBearerToken("", TEST_SYNC_KEY)).toBe(false);
    expect(verifyBearerToken("Bearer ", TEST_SYNC_KEY)).toBe(false);
    expect(verifyBearerToken(`Basic ${TEST_SYNC_KEY}`, TEST_SYNC_KEY)).toBe(
      false
    );
    expect(verifyBearerToken(TEST_SYNC_KEY, TEST_SYNC_KEY)).toBe(false);
    expect(verifyBearerToken(`Bearer ${TEST_SYNC_KEY}`, "")).toBe(false);
    expect(verifyBearerToken(`Bearer ${TEST_SYNC_KEY}`, undefined)).toBe(false);
  });
});

describe("neon helper safe no-op without DATABASE_URL", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("skips insert, fetch, and delete cleanly when DATABASE_URL is empty", async () => {
    await expect(
      insertDownloadLog({
        url: "https://www.tiktok.com/@user/video/123",
        platform: "tiktok",
        title: "Sample",
        requestedFormat: "mp4",
      })
    ).resolves.toBeUndefined();

    await expect(fetchPendingLogs(100)).resolves.toEqual([]);
    await expect(deleteLogsByIds([1, 2, 3])).resolves.toBe(0);
    await expect(deleteLogsByIds([])).resolves.toBe(0);
  });

  it("normalizes DATABASE_URL and strips quotes, prefixes, and channel_binding", () => {
    expect(normalizeDatabaseUrl(undefined)).toBeNull();
    expect(normalizeDatabaseUrl("   ")).toBeNull();

    const expected =
      "postgresql://user:pass@ep-example.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";

    expect(normalizeDatabaseUrl(`  '${expected}&channel_binding=require'  `)).toBe(
      expected
    );
    expect(normalizeDatabaseUrl(`psql '${expected}'`)).toBe(expected);
    expect(normalizeDatabaseUrl(`DATABASE_URL="${expected}"`)).toBe(expected);

    expect(() =>
      normalizeDatabaseUrl("PGHOST='ep-example.aws.neon.tech'")
    ).toThrow(/postgres/i);
  });
});

describe("internal sync API routes", () => {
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

  it("GET /api/v1/internal/pending-logs returns 401 when token is wrong, missing, or secret unset", async () => {
    const resMissing = await pendingLogsGet(makePendingRequest());
    expect(resMissing.status).toBe(401);

    const resWrong = await pendingLogsGet(
      makePendingRequest({ Authorization: "Bearer nope" })
    );
    expect(resWrong.status).toBe(401);

    delete process.env.SYNC_API_KEY;
    const resUnset = await pendingLogsGet(
      makePendingRequest({ Authorization: `Bearer ${TEST_SYNC_KEY}` })
    );
    expect(resUnset.status).toBe(401);
  });

  it("GET /api/v1/internal/pending-logs returns 200 with logs array without requiring Origin header", async () => {
    const res = await pendingLogsGet(
      makePendingRequest({
        Authorization: `Bearer ${TEST_SYNC_KEY}`,
        Origin: "https://script.google.com",
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, logs: [] });
  });

  it("POST /api/v1/internal/ack-logs returns 401 when unauthorized", async () => {
    const res = await ackLogsPost(
      makeAckRequest(JSON.stringify({ ids: [1, 2] }), {
        Authorization: "Bearer invalid-token",
      })
    );
    expect(res.status).toBe(401);
  });

  it("POST /api/v1/internal/ack-logs rejects invalid payloads with 400", async () => {
    const authHeaders = { Authorization: `Bearer ${TEST_SYNC_KEY}` };

    const badPayloads = [
      "{not-json",
      JSON.stringify({}),
      JSON.stringify({ ids: "1,2" }),
      JSON.stringify({ ids: [0] }),
      JSON.stringify({ ids: [-5] }),
      JSON.stringify({ ids: [1.5] }),
      JSON.stringify({ ids: ["1"] }),
      JSON.stringify({ ids: [1, null] }),
    ];

    for (const raw of badPayloads) {
      const res = await ackLogsPost(makeAckRequest(raw, authHeaders));
      expect(res.status, `Expected 400 for payload: ${raw}`).toBe(400);
      const body = await res.json();
      expect(body.ok).toBe(false);
    }
  });

  it("POST /api/v1/internal/ack-logs accepts valid positive integer ids and returns deletedCount", async () => {
    const res = await ackLogsPost(
      makeAckRequest(JSON.stringify({ ids: [1, 2, 42] }), {
        Authorization: `Bearer ${TEST_SYNC_KEY}`,
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, deletedCount: 0 });
  });

  it("DELETE /api/v1/internal/pending-logs enforces auth, validates ids, and returns { ok, deleted }", async () => {
    const reqNoAuth = new Request(
      "https://downloader.example.com/api/v1/internal/pending-logs",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [1, 2] }),
      }
    );
    expect((await pendingLogsDelete(reqNoAuth)).status).toBe(401);

    const reqBad = new Request(
      "https://downloader.example.com/api/v1/internal/pending-logs",
      {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${TEST_SYNC_KEY}`,
        },
        body: JSON.stringify({ ids: [-1] }),
      }
    );
    expect((await pendingLogsDelete(reqBad)).status).toBe(400);

    const reqOk = new Request(
      "https://downloader.example.com/api/v1/internal/pending-logs",
      {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${TEST_SYNC_KEY}`,
        },
        body: JSON.stringify({ ids: [1, 2, 42] }),
      }
    );
    const resOk = await pendingLogsDelete(reqOk);
    expect(resOk.status).toBe(200);
    expect(await resOk.json()).toEqual({ ok: true, deleted: 0 });
  });
});

