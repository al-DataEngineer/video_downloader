import { describe, expect, it } from "vitest";
import {
  extractClientIp,
  SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";

describe("SlidingWindowRateLimiter", () => {
  it("enforces per-IP sliding window limit and recovers after window passes", () => {
    let clock = 1_000_000;
    const limiter = new SlidingWindowRateLimiter({
      maxPerMinute: 2,
      hourlyBudget: 100,
      windowMs: 60_000,
      now: () => clock,
    });

    const first = limiter.check("203.0.113.10");
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);

    clock += 10_000;
    const second = limiter.check("203.0.113.10");
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);

    clock += 5_000;
    const blocked = limiter.check("203.0.113.10");
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("ip_limit");
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different IP should still be allowed
    expect(limiter.check("203.0.113.20").allowed).toBe(true);

    // After first hit expires (60s from 1_000_000), request allowed again
    clock = 1_061_000;
    const recovered = limiter.check("203.0.113.10");
    expect(recovered.allowed).toBe(true);
  });

  it("enforces global hourly budget guard across multiple IPs", () => {
    let clock = 5_000_000;
    const limiter = new SlidingWindowRateLimiter({
      maxPerMinute: 10,
      hourlyBudget: 3,
      budgetWindowMs: 3_600_000,
      now: () => clock,
    });

    expect(limiter.check("198.51.100.1").allowed).toBe(true);
    expect(limiter.check("198.51.100.2").allowed).toBe(true);
    expect(limiter.check("198.51.100.3").allowed).toBe(true);

    const blocked = limiter.check("198.51.100.4");
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("hourly_budget");

    clock += 3_600_001;
    expect(limiter.check("198.51.100.4").allowed).toBe(true);
  });
});

describe("extractClientIp", () => {
  it("prefers x-vercel-forwarded-for and takes the first valid IP", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "203.0.113.42, 10.0.0.1",
      "x-forwarded-for": "198.51.100.99",
    });
    expect(extractClientIp(headers)).toBe("203.0.113.42");
  });

  it("falls back to x-forwarded-for or unknown", () => {
    const headers = new Headers({ "x-forwarded-for": "198.51.100.77, 10.0.0.2" });
    expect(extractClientIp(headers)).toBe("198.51.100.77");
    expect(extractClientIp(new Headers())).toBe("unknown");
  });
});
