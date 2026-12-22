export interface RateLimitDecision {
  allowed: boolean;
  reason?: "ip_limit" | "hourly_budget";
  remaining: number;
  limit: number;
  resetAt: Date;
  retryAfterSeconds: number;
}

export interface RateLimiterOptions {
  maxPerMinute: number;
  hourlyBudget: number;
  windowMs?: number;
  budgetWindowMs?: number;
  maxTrackedKeys?: number;
  now?: () => number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_BUDGET_WINDOW_MS = 3_600_000;
const DEFAULT_MAX_TRACKED_KEYS = 2_000;

/**
 * In-memory sliding-window rate limiter with a global hourly budget guard.
 * Note: On serverless platforms like Vercel, state is scoped per warm instance.
 * It provides strong burst & quota-drain protection without needing a database.
 */
export class SlidingWindowRateLimiter {
  private readonly maxPerMinute: number;
  private readonly hourlyBudget: number;
  private readonly windowMs: number;
  private readonly budgetWindowMs: number;
  private readonly maxTrackedKeys: number;
  private readonly now: () => number;

  private readonly ipHits = new Map<string, number[]>();
  private globalHits: number[] = [];

  constructor(options: RateLimiterOptions) {
    this.maxPerMinute = Math.max(1, options.maxPerMinute);
    this.hourlyBudget = Math.max(1, options.hourlyBudget);
    this.windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    this.budgetWindowMs = options.budgetWindowMs ?? DEFAULT_BUDGET_WINDOW_MS;
    this.maxTrackedKeys = options.maxTrackedKeys ?? DEFAULT_MAX_TRACKED_KEYS;
    this.now = options.now ?? Date.now;
  }

  private pruneTimestamps(list: number[], cutoff: number): number[] {
    let idx = 0;
    while (idx < list.length && (list[idx] ?? 0) <= cutoff) {
      idx += 1;
    }
    return idx === 0 ? list : list.slice(idx);
  }

  private cleanupStaleKeys(cutoff: number): void {
    if (this.ipHits.size <= this.maxTrackedKeys) return;
    for (const [key, hits] of this.ipHits.entries()) {
      const pruned = this.pruneTimestamps(hits, cutoff);
      if (pruned.length === 0) {
        this.ipHits.delete(key);
      } else {
        this.ipHits.set(key, pruned);
      }
    }
    // If still above cap, evict oldest inserted keys
    while (this.ipHits.size > this.maxTrackedKeys) {
      const oldestKey = this.ipHits.keys().next().value;
      if (oldestKey === undefined) break;
      this.ipHits.delete(oldestKey);
    }
  }

  public check(clientKey: string): RateLimitDecision {
    const nowMs = this.now();
    const minuteCutoff = nowMs - this.windowMs;
    const hourCutoff = nowMs - this.budgetWindowMs;

    this.globalHits = this.pruneTimestamps(this.globalHits, hourCutoff);

    // 1. Check global hourly budget first (protects RapidAPI monthly quota)
    if (this.globalHits.length >= this.hourlyBudget) {
      const oldestGlobal = this.globalHits[0] ?? nowMs;
      const resetMs = oldestGlobal + this.budgetWindowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
      return {
        allowed: false,
        reason: "hourly_budget",
        remaining: 0,
        limit: this.maxPerMinute,
        resetAt: new Date(resetMs),
        retryAfterSeconds,
      };
    }

    // 2. Check per-IP sliding window
    const normalizedKey = clientKey.trim() || "unknown";
    const existing = this.pruneTimestamps(
      this.ipHits.get(normalizedKey) ?? [],
      minuteCutoff
    );

    if (existing.length >= this.maxPerMinute) {
      this.ipHits.set(normalizedKey, existing);
      const oldestHit = existing[0] ?? nowMs;
      const resetMs = oldestHit + this.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
      return {
        allowed: false,
        reason: "ip_limit",
        remaining: 0,
        limit: this.maxPerMinute,
        resetAt: new Date(resetMs),
        retryAfterSeconds,
      };
    }

    existing.push(nowMs);
    this.ipHits.set(normalizedKey, existing);
    this.globalHits.push(nowMs);
    this.cleanupStaleKeys(minuteCutoff);

    const oldestHit = existing[0] ?? nowMs;
    const resetMs = oldestHit + this.windowMs;

    return {
      allowed: true,
      remaining: Math.max(0, this.maxPerMinute - existing.length),
      limit: this.maxPerMinute,
      resetAt: new Date(resetMs),
      retryAfterSeconds: 0,
    };
  }

  public reset(): void {
    this.ipHits.clear();
    this.globalHits = [];
  }

  public stats(): { trackedClients: number; hourlyUsed: number; hourlyBudget: number } {
    const hourCutoff = this.now() - this.budgetWindowMs;
    this.globalHits = this.pruneTimestamps(this.globalHits, hourCutoff);
    return {
      trackedClients: this.ipHits.size,
      hourlyUsed: this.globalHits.length,
      hourlyBudget: this.hourlyBudget,
    };
  }
}

/**
 * Extracts client IP safely from Vercel / reverse-proxy headers.
 */
export function extractClientIp(headers: Headers): string {
  const candidates = [
    headers.get("x-vercel-forwarded-for"),
    headers.get("cf-connecting-ip"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for"),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const first = raw.split(",")[0]?.trim();
    if (first && isPlausibleIp(first)) {
      return first;
    }
  }

  return "unknown";
}

function isPlausibleIp(value: string): boolean {
  if (value.length > 64) return false;
  // IPv4 or IPv6 basic character check
  return /^[0-9a-fA-F.:]+$/.test(value);
}

let sharedLimiter: SlidingWindowRateLimiter | null = null;
let sharedConfigKey = "";

export function getRateLimiter(
  maxPerMinute: number,
  hourlyBudget: number
): SlidingWindowRateLimiter {
  const key = `${maxPerMinute}:${hourlyBudget}`;
  if (!sharedLimiter || sharedConfigKey !== key) {
    sharedLimiter = new SlidingWindowRateLimiter({
      maxPerMinute,
      hourlyBudget,
    });
    sharedConfigKey = key;
  }
  return sharedLimiter;
}

export function resetSharedRateLimiter(): void {
  sharedLimiter = null;
  sharedConfigKey = "";
}
