export const MAX_JSON_BODY_BYTES = 8 * 1024; // 8 KB strict cap

export type JsonReadResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; code: string; message: string };

/**
 * Reads and parses a JSON request body while strictly enforcing a maximum
 * byte size limit (prevents oversized payload DoS / memory exhaustion).
 */
export async function readJsonWithSizeLimit(
  request: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<JsonReadResult> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "Ukuran permintaan melebihi batas maksimal yang diizinkan.",
      };
    }
  }

  let rawText: string;
  try {
    if (request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return {
            ok: false,
            status: 413,
            code: "PAYLOAD_TOO_LARGE",
            message: "Ukuran permintaan melebihi batas maksimal yang diizinkan.",
          };
        }
        chunks.push(value);
      }

      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      rawText = new TextDecoder("utf-8").decode(merged);
    } else {
      rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > maxBytes) {
        return {
          ok: false,
          status: 413,
          code: "PAYLOAD_TOO_LARGE",
          message: "Ukuran permintaan melebihi batas maksimal yang diizinkan.",
        };
      }
    }
  } catch {
    return {
      ok: false,
      status: 400,
      code: "INVALID_REQUEST",
      message: "Gagal membaca body permintaan.",
    };
  }

  try {
    const data: unknown = JSON.parse(rawText);
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      status: 400,
      code: "INVALID_REQUEST",
      message: "Body permintaan harus berupa JSON yang valid.",
    };
  }
}

const FORMULA_INJECTION_PREFIX = /^[=+\-@\t\r]/;

/**
 * Neutralizes CSV / Google Sheets Formula Injection (CWE-1236) on free-text
 * fields by prefixing a leading single quote when the text begins with a
 * formula-trigger character (=, +, -, @, tab, CR).
 * Does not modify safe URLs like `https://...`.
 */
export function sanitizeForSpreadsheet(value: string): string {
  if (!value) return value;
  if (FORMULA_INJECTION_PREFIX.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Sanitizes filenames for Content-Disposition headers to prevent HTTP header
 * injection (\r, \n, quotes) and path traversal (../).
 */
export function sanitizeDownloadFilename(
  rawName: string,
  fallback = "download"
): string {
  const cleaned = rawName
    .replace(/[\r\n\0"\\/]+/g, " ")
    .replace(/\.\.+/g, ".")
    .replace(/[^\w.\- ]+/g, "")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

