import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROBE_TOKEN = "p4k_9f8a7c6b5e4d3a2f1e0d9c8b7a6f5e4d";
const TEST_URL = "https://www.youtube.com/watch?v=LXb3EKWsInQ";
const TEST_FORMATS = ["1440p", "2160p", "4k"] as const;

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export async function GET(request: Request): Promise<NextResponse> {
  const provided = request.headers.get("x-probe-token")?.trim() ?? "";
  if (!provided || !safeEqual(provided, PROBE_TOKEN)) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  const env = getServerEnv();
  if (!env.hasPrimaryRapidApi || !env.RAPIDAPI_ENDPOINT_URL) {
    return NextResponse.json(
      { ok: false, error: "Primary RapidAPI not configured" },
      { status: 503 }
    );
  }

  const endpoint = env.RAPIDAPI_ENDPOINT_URL.replace(
    /\/fetch\/?$/i,
    "/youtube/download"
  );

  const results: Array<{
    format: string;
    httpStatus: number;
    ok: boolean;
    filename: string | null;
    width: number | null;
    height: number | null;
    message: string | null;
  }> = [];

  for (const format of TEST_FORMATS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "X-RapidAPI-Key": env.RAPIDAPI_KEY,
          "X-RapidAPI-Host": env.RAPIDAPI_HOST,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ url: TEST_URL, format }),
        signal: controller.signal,
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      const data =
        json && typeof json.data === "object" && json.data !== null
          ? (json.data as Record<string, unknown>)
          : json;
      results.push({
        format,
        httpStatus: res.status,
        ok: Boolean(data?.ok ?? json?.ok ?? res.ok),
        filename: typeof data?.filename === "string" ? data.filename : null,
        width: typeof data?.width === "number" ? data.width : null,
        height: typeof data?.height === "number" ? data.height : null,
        message:
          typeof json?.message === "string"
            ? json.message
            : typeof json?.error === "string"
              ? json.error
              : typeof data?.message === "string"
                ? data.message
                : null,
      });
    } catch (err) {
      results.push({
        format,
        httpStatus: 0,
        ok: false,
        filename: null,
        width: null,
        height: null,
        message: err instanceof Error ? err.name : "fetch_error",
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return NextResponse.json(
    { ok: true, results },
    { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
