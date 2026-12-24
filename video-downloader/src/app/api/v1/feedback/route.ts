import { NextResponse } from "next/server";
import { insertUserFeedback } from "@/lib/db/neon";
import { FeedbackRequestSchema } from "@/lib/db/schemas";
import { logger } from "@/lib/logger";
import { extractClientIp } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

// Lightweight in-memory per-IP rate limit (5 submissions per minute)
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 5;
const ipTimestamps = new Map<string, number[]>();

function isFeedbackRateLimited(ip: string, now = Date.now()): boolean {
  const history = (ipTimestamps.get(ip) ?? []).filter(
    (ts) => now - ts < WINDOW_MS
  );
  if (history.length >= MAX_PER_WINDOW) {
    ipTimestamps.set(ip, history);
    return true;
  }
  history.push(now);
  ipTimestamps.set(ip, history);

  // Simple cleanup when map grows large
  if (ipTimestamps.size > 500) {
    for (const [key, list] of ipTimestamps.entries()) {
      const fresh = list.filter((ts) => now - ts < WINDOW_MS);
      if (fresh.length === 0) {
        ipTimestamps.delete(key);
      } else {
        ipTimestamps.set(key, fresh);
      }
    }
  }
  return false;
}

export async function POST(request: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_REQUEST",
          message: "Body permintaan harus berupa JSON yang valid.",
        },
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = FeedbackRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Data masukan tidak valid.";
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_REQUEST",
          message: firstIssue,
        },
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Honeypot anti-spam: return 200 silently without saving to DB
  if (
    (parsed.data.company && parsed.data.company.trim().length > 0) ||
    (parsed.data.website && parsed.data.website.trim().length > 0)
  ) {
    logger.warn("feedback.honeypot_triggered", { ip: clientIp });
    return NextResponse.json(
      { ok: true, id: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (isFeedbackRateLimited(clientIp)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message:
            "Terlalu banyak masukan dalam waktu singkat. Coba lagi sebentar lagi.",
        },
      },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const id = await insertUserFeedback({
      category: parsed.data.category,
      rating: parsed.data.rating ?? null,
      name: parsed.data.name ?? null,
      message: parsed.data.message,
    });

    logger.info("feedback.created", {
      id,
      category: parsed.data.category,
      hasRating: Boolean(parsed.data.rating),
      ip: clientIp,
    });

    return NextResponse.json(
      { ok: true, id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("feedback.insert_failed", {
      error: error instanceof Error ? error.message : "Unknown database error",
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "Maaf, gagal menyimpan masukan saat ini. Silakan coba lagi sebentar lagi.",
        },
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

