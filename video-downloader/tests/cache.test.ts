import { describe, expect, it, vi } from "vitest";
import { LruTtlCache } from "@/lib/cache/ttl-cache";

describe("LruTtlCache", () => {
  it("expires entries after TTL", () => {
    let clock = 1_000;
    const cache = new LruTtlCache<string>({
      ttlMs: 5_000,
      maxEntries: 10,
      now: () => clock,
    });

    cache.set("k1", "v1");
    expect(cache.get("k1")).toBe("v1");

    clock += 5_001;
    expect(cache.get("k1")).toBeUndefined();
  });

  it("evicts least recently used entry when capacity is exceeded", () => {
    const cache = new LruTtlCache<string>({
      ttlMs: 60_000,
      maxEntries: 2,
    });

    cache.set("a", "1");
    cache.set("b", "2");
    // Access "a" so "b" becomes least recently used
    expect(cache.get("a")).toBe("1");

    cache.set("c", "3");
    expect(cache.get("a")).toBe("1");
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("c")).toBe("3");
  });

  it("coalesces concurrent in-flight requests to avoid duplicate upstream calls", async () => {
    const cache = new LruTtlCache<string>({
      ttlMs: 60_000,
      maxEntries: 10,
    });

    let resolveLoader!: (value: string) => void;
    const loader = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoader = resolve;
        })
    );

    const p1 = cache.getOrCoalesce("same-url", loader);
    const p2 = cache.getOrCoalesce("same-url", loader);

    expect(loader).toHaveBeenCalledTimes(1);
    resolveLoader("payload-ok");

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual({ value: "payload-ok", status: "miss" });
    expect(r2).toEqual({ value: "payload-ok", status: "coalesced" });

    // Next call hits warm cache
    const r3 = await cache.getOrCoalesce("same-url", loader);
    expect(r3).toEqual({ value: "payload-ok", status: "hit" });
    expect(loader).toHaveBeenCalledTimes(1);
  });
});
