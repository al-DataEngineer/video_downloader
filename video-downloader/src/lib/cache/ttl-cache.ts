export type CacheStatus = "hit" | "coalesced" | "miss";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface LruTtlCacheOptions {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}

/**
 * In-memory LRU TTL cache with in-flight request coalescing.
 * Prevents duplicate upstream RapidAPI calls for identical URLs within the TTL
 * or when multiple concurrent requests arrive simultaneously.
 */
export class LruTtlCache<T> {
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();

  constructor(options: LruTtlCacheOptions) {
    this.ttlMs = Math.max(1, options.ttlMs);
    this.maxEntries = Math.max(1, options.maxEntries);
    this.now = options.now ?? Date.now;
  }

  public get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }

    // Refresh recency for LRU ordering (Map preserves insertion order)
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  public set(key: string, value: T, customTtlMs?: number): void {
    const ttl = Math.max(1, customTtlMs ?? this.ttlMs);
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }

    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }

    this.entries.set(key, {
      value,
      expiresAt: this.now() + ttl,
    });
  }

  public delete(key: string): boolean {
    return this.entries.delete(key);
  }

  public clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }

  public async getOrCoalesce(
    key: string,
    loader: () => Promise<T>
  ): Promise<{ value: T; status: CacheStatus }> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return { value: cached, status: "hit" };
    }

    const existingPromise = this.inFlight.get(key);
    if (existingPromise) {
      const value = await existingPromise;
      return { value, status: "coalesced" };
    }

    const pending = loader()
      .then((value) => {
        this.set(key, value);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, pending);
    const value = await pending;
    return { value, status: "miss" };
  }

  public stats(): { entries: number; maxEntries: number; inFlight: number } {
    const current = this.now();
    for (const [key, entry] of this.entries.entries()) {
      if (entry.expiresAt <= current) {
        this.entries.delete(key);
      }
    }
    return {
      entries: this.entries.size,
      maxEntries: this.maxEntries,
      inFlight: this.inFlight.size,
    };
  }
}

let sharedMediaCache: LruTtlCache<unknown> | null = null;
let sharedCacheKey = "";

export function getMediaCache<T>(
  ttlSeconds: number,
  maxEntries: number
): LruTtlCache<T> {
  const key = `${ttlSeconds}:${maxEntries}`;
  if (!sharedMediaCache || sharedCacheKey !== key) {
    sharedMediaCache = new LruTtlCache<unknown>({
      ttlMs: ttlSeconds * 1000,
      maxEntries,
    });
    sharedCacheKey = key;
  }
  return sharedMediaCache as LruTtlCache<T>;
}

export function resetSharedMediaCache(): void {
  sharedMediaCache = null;
  sharedCacheKey = "";
}
