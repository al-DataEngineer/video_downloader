import { NextResponse } from "next/server";
import { fetchPendingFeedback } from "@/lib/db/neon";
import { logger } from "@/lib/logger";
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
export async function GET(request: Request): Promise<NextResponse> {
  const authError = requireSyncAuth(request);
  if (authError) {
    return authError;
  }

  try {
    const items = await fetchPendingFeedback(100);
    return NextResponse.json(
      { ok: true, items },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("internal.pending_feedback_failed", {
      error: error instanceof Error ? error.message : "Unknown database error",
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to fetch pending feedback.",
        },
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

