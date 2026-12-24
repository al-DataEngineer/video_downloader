import { NextResponse } from "next/server";
import { deleteFeedbackByIds } from "@/lib/db/neon";
import { AckFeedbackSchema } from "@/lib/db/schemas";
import { logger } from "@/lib/logger";
import { readJsonWithSizeLimit } from "@/lib/security/http-security";
import { requireSyncAuth } from "@/lib/security/sync-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

/**
 * Server-to-server endpoint for Google Apps Script.
 * Secured by `Authorization: Bearer <SYNC_API_KEY>`.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const authError = requireSyncAuth(request);
  if (authError) {
    return authError;
  }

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

  const parsed = AckFeedbackSchema.safeParse(jsonResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_REQUEST",
          message: "Field 'ids' must be an array of positive integers.",
        },
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const deleted = await deleteFeedbackByIds(parsed.data.ids);
    return NextResponse.json(
      { ok: true, deleted },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("internal.ack_feedback_failed", {
      count: parsed.data.ids.length,
      error: error instanceof Error ? error.message : "Unknown database error",
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to delete acknowledged feedback.",
        },
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

