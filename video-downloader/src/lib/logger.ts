export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /(api[-_]?key|rapidapi[-_]?key|authorization|cookie|token|secret|password|credential|x-rapidapi-key)/i;

function maskValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    return "[REDACTED]";
  }
  if (key.toLowerCase() === "ip" && typeof value === "string") {
    return anonymizeIp(value);
  }
  if (typeof value === "string" && (key.toLowerCase() === "url" || key.toLowerCase() === "sourceurl")) {
    return redactUrlForLog(value);
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return sanitizeMeta(value as Record<string, unknown>);
  }
  if (Array.isArray(value)) {
    return value.map((item) =>
      item && typeof item === "object"
        ? sanitizeMeta(item as Record<string, unknown>)
        : item
    );
  }
  return value;
}

export function sanitizeMeta(
  meta?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    output[key] = maskValue(key, value);
  }
  return output;
}

export function redactUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.protocol}//${parsed.hostname}/[redacted]`;
  } catch {
    return "[invalid-url]";
  }
}

export function anonymizeIp(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed || trimmed === "unknown") return "unknown";
  if (trimmed.includes(".")) {
    const parts = trimmed.split(".");
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
  }
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    return `${parts.slice(0, 3).join(":")}::/48`;
  }
  return "[redacted-ip]";
}

function getConfiguredLevel(): LogLevel {
  const envLevel = process.env.LOG_LEVEL?.toLowerCase();
  if (
    envLevel === "debug" ||
    envLevel === "info" ||
    envLevel === "warn" ||
    envLevel === "error"
  ) {
    return envLevel;
  }
  return process.env.NODE_ENV === "test" ? "error" : "info";
}

function emit(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const minLevel = getConfiguredLevel();
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[minLevel]) {
    return;
  }

  const record = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };

  const line = JSON.stringify(record);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  debug: (event: string, meta?: Record<string, unknown>) =>
    emit("debug", event, meta),
  info: (event: string, meta?: Record<string, unknown>) =>
    emit("info", event, meta),
  warn: (event: string, meta?: Record<string, unknown>) =>
    emit("warn", event, meta),
  error: (event: string, meta?: Record<string, unknown>) =>
    emit("error", event, meta),
};
