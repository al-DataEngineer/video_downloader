import { NextResponse } from "next/server";
import { fetchPendingLogs } from "@/lib/db/neon";
import { logger } from "@/lib/logger";
import { requireSyncAuth } from "@/lib/security/sync-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

/**
 * Server-to-server endpoint for Google Apps Script.
 * Deliberately skips browser Origin Guard; secured by `Authorization: Bearer <SYNC_API_KEY>`.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const authError = requireSyncAuth(request);
  if (authError) {
    return authError;
  }

  try {
    const logs = await fetchPendingLogs(100);
    return NextResponse.json(
      { ok: true, logs },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("internal.pending_logs_failed", {
      error: error instanceof Error ? error.message : "Unknown database error",
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to fetch pending logs.",
        },
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

