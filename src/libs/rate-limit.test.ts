import { beforeEach, describe, expect, it } from "vitest";

import {
  checkRateLimit,
  MAX_ATTEMPTS_GLOBAL,
  MAX_ATTEMPTS_PER_KEY,
  resetAllRateLimits,
  resetRateLimit,
} from "./rate-limit";

beforeEach(() => {
  resetAllRateLimits();
});

describe("checkRateLimit", () => {
  it("allows up to the per-key limit then blocks", () => {
    const key = "test:allow-then-block";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_KEY; attempt += 1) {
      expect(checkRateLimit(key).allowed).toBe(true);
    }

    const blocked = checkRateLimit(key);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets a key on demand (e.g. after a successful login)", () => {
    const key = "test:reset";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_KEY; attempt += 1) checkRateLimit(key);
    expect(checkRateLimit(key).allowed).toBe(false);

    resetRateLimit(key);
    expect(checkRateLimit(key).allowed).toBe(true);
  });

  it("keeps separate counters per key", () => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_KEY; attempt += 1)
      checkRateLimit("test:key-a");
    expect(checkRateLimit("test:key-a").allowed).toBe(false);
    expect(checkRateLimit("test:key-b").allowed).toBe(true);
  });

  it("enforces a global backstop against key rotation (spoofed IPs)", () => {
    // Each distinct key stays under its own limit, but rotating keys must still
    // hit the global cap.
    let allowed = 0;
    for (let i = 0; i < MAX_ATTEMPTS_GLOBAL; i += 1) {
      if (checkRateLimit(`rotate:${i}`).allowed) allowed += 1;
    }
    expect(allowed).toBe(MAX_ATTEMPTS_GLOBAL);
    expect(checkRateLimit("rotate:overflow").allowed).toBe(false);
  });

  it("does not let successful logins exhaust the global backstop", () => {
    // Simulate many SUCCESSFUL logins (each check followed by reset): far more
    // than the global cap, yet no one should be blocked because reset undoes the
    // global contribution.
    for (let i = 0; i < MAX_ATTEMPTS_GLOBAL * 2; i += 1) {
      const key = `ip:${i}`;
      expect(checkRateLimit(key).allowed).toBe(true);
      resetRateLimit(key); // success
    }
    // A fresh attempt is still allowed (global not saturated by successes).
    expect(checkRateLimit("ip:new").allowed).toBe(true);
  });
});
