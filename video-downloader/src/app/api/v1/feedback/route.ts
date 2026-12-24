import { NextResponse } from "next/server";
import { insertUserFeedback } from "@/lib/db/neon";
import { FeedbackRequestSchema } from "@/lib/db/schemas";
import { logger } from "@/lib/logger";
import { readJsonWithSizeLimit } from "@/lib/security/http-security";
import {
  extractClientIp,
  SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

// Bounded per-IP + global rate limiter for feedback (5/min per IP, 120/hr global)
const feedbackLimiter = new SlidingWindowRateLimiter({
  maxPerMinute: 5,
  hourlyBudget: 120,
});

export async function POST(request: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers);

  const jsonResult = await readJsonWithSizeLimit(request);
  if (!jsonResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: jsonResult.code,
          message: jsonResult.message,
        },
      },
      { status: jsonResult.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = FeedbackRequestSchema.safeParse(jsonResult.data);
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

  const rateDecision = feedbackLimiter.check(clientIp);
  if (!rateDecision.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message:
            "Terlalu banyak masukan dalam waktu singkat. Coba lagi sebentar lagi.",
        },
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rateDecision.retryAfterSeconds),
        },
      }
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
