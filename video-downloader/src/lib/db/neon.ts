import { neon } from "@neondatabase/serverless";

export interface DownloadLogInput {
  url: string;
  platform: string;
  title?: string | null;
  requestedFormat?: string | null;
}

export interface DownloadLogRow {
  id: number;
  url: string;
  platform: string;
  title: string | null;
  requested_format: string | null;
  created_at: string;
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith("'") && trimmed.endsWith("'")) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"')))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Sanitizes `DATABASE_URL` before passing it to `@neondatabase/serverless`.
 * - Returns `null` when empty/unset (safe no-op mode).
 * - Strips accidental outer quotes, `DATABASE_URL=`, or `psql ` prefixes.
 * - Drops `channel_binding` query parameter for Neon HTTP driver compatibility.
 * - Throws a non-sensitive error if the value is not a `postgres(ql)://` URI
 *   (e.g., if `PGHOST=...` key-value lines were pasted instead).
 */
export function normalizeDatabaseUrl(
  raw: string | undefined
): string | null {
  if (!raw) {
    return null;
  }

  let cleaned = stripOuterQuotes(raw);
  if (!cleaned) {
    return null;
  }

  // Handle accidental "DATABASE_URL=..." paste
  if (/^DATABASE_URL\s*=/i.test(cleaned)) {
    cleaned = stripOuterQuotes(cleaned.replace(/^DATABASE_URL\s*=\s*/i, ""));
  }

  // Handle accidental "psql 'postgresql://...'" paste from Neon Console
  if (/^psql\s+/i.test(cleaned)) {
    cleaned = stripOuterQuotes(cleaned.replace(/^psql\s+/i, ""));
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(
      "DATABASE_URL is not a valid postgres:// or postgresql:// connection URI (check Vercel env; do not paste PGHOST=... parameters)."
    );
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(
      "DATABASE_URL must use the postgresql:// or postgres:// protocol."
    );
  }

  if (parsed.searchParams.has("channel_binding")) {
    parsed.searchParams.delete("channel_binding");
  }

  return parsed.toString();
}

function getSqlClient() {
  const connectionString = normalizeDatabaseUrl(process.env.DATABASE_URL);
  if (!connectionString) {
    return null;
  }
  return neon(connectionString);
}

/**
 * Inserts a download extraction record into the `download_logs` staging buffer.
 * Safely skips without error when `DATABASE_URL` is not configured.
 */
export async function insertDownloadLog({
  url,
  platform,
  title,
  requestedFormat,
}: DownloadLogInput): Promise<void> {
  const sql = getSqlClient();
  if (!sql) {
    return;
  }

  const safePlatform = platform.slice(0, 32);
  const safeFormat = requestedFormat ? requestedFormat.slice(0, 32) : null;

  await sql.query(
    `INSERT INTO download_logs (url, platform, title, requested_format)
     VALUES ($1, $2, $3, $4)`,
    [url, safePlatform, title ?? null, safeFormat]
  );
}

/**
 * Fetches up to `limit` (clamped 1..100) oldest rows from `download_logs`.
 * Returns an empty array when `DATABASE_URL` is not configured.
 */
export async function fetchPendingLogs(
  limit = 100
): Promise<DownloadLogRow[]> {
  const sql = getSqlClient();
  if (!sql) {
    return [];
  }

  const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit) || 100));

  const rows = await sql.query(
    `SELECT id, url, platform, title, requested_format, created_at
     FROM download_logs
     ORDER BY id ASC
     LIMIT $1`,
    [safeLimit]
  );

  return (rows as Record<string, unknown>[]).map((row) => ({
    id: Number(row.id),
    url: String(row.url),
    platform: String(row.platform),
    title:
      row.title === null || row.title === undefined ? null : String(row.title),
    requested_format:
      row.requested_format === null || row.requested_format === undefined
        ? null
        : String(row.requested_format),
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  }));
}

/**
 * Deletes rows from `download_logs` matching the given array of positive integer IDs.
 * Returns the number of deleted rows (0 if `DATABASE_URL` is unset or `ids` is empty).
 */
export async function deleteLogsByIds(ids: number[]): Promise<number> {
  if (ids.length === 0) {
    return 0;
  }

  const sql = getSqlClient();
  if (!sql) {
    return 0;
  }

  const rows = await sql.query(
    `DELETE FROM download_logs
     WHERE id = ANY($1::bigint[])
     RETURNING id`,
    [ids]
  );

  return Array.isArray(rows) ? rows.length : 0;
}
