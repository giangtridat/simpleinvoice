/**
 * In-memory sliding-window rate limiter. Two layers per limiter:
 *  - per-key: the normal limit (e.g. per client IP for login, per user for create).
 *  - GLOBAL backstop: a cap on total attempts across ALL keys in the window, so an
 *    attacker who rotates the key (e.g. spoofing X-Forwarded-For — see
 *    request-security.ts) still can't exceed a bounded number of attempts.
 *
 * Memory is bounded: empty keys are evicted and the key map is hard-capped, so
 * key rotation cannot grow the map without limit.
 *
 * Each limiter is an INDEPENDENT instance (own window + counters + config), so
 * login traffic and invoice-create traffic never share a quota.
 *
 * LIMITATION (fine for this assessment; document if productionised): state is
 * per-process and resets on restart — a multi-instance deployment needs a shared
 * store (e.g. Redis) for both layers.
 */
const MAX_TRACKED_KEYS = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds the caller should wait before retrying (0 when allowed). */
  retryAfterSeconds: number;
  /**
   * The exact timestamp this attempt recorded in the global window (present only
   * when `allowed`). Pass it back to `reset` on success so the RIGHT entry is
   * removed — see the note there.
   */
  recordedAt?: number;
}

export interface RateLimiterConfig {
  windowMs: number;
  /** Per-key attempts allowed per window. */
  maxPerKey: number;
  /** Backstop across ALL keys per window — bounds key-rotation attacks. */
  maxGlobal: number;
  maxTrackedKeys?: number;
}

export interface RateLimiter {
  check: (key: string) => RateLimitResult;
  reset: (key: string, recordedAt?: number) => void;
  resetAll: () => void;
}

export function createSlidingWindowRateLimiter(config: RateLimiterConfig): RateLimiter {
  const { windowMs, maxPerKey, maxGlobal, maxTrackedKeys = MAX_TRACKED_KEYS } = config;
  const attemptsByKey = new Map<string, number[]>();
  let globalAttempts: number[] = [];

  function pruneOld(timestamps: number[], now: number): number[] {
    return timestamps.filter((at) => now - at < windowMs);
  }

  function retryAfter(oldest: number, now: number): number {
    return Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
  }

  /** Bounds memory: drop empty keys and hard-cap the number of tracked keys. */
  function evictIfNeeded(now: number): void {
    if (attemptsByKey.size <= maxTrackedKeys) return;
    for (const [key, timestamps] of attemptsByKey) {
      if (pruneOld(timestamps, now).length === 0) attemptsByKey.delete(key);
    }
    while (attemptsByKey.size > maxTrackedKeys) {
      const oldestKey = attemptsByKey.keys().next().value;
      if (oldestKey === undefined) break;
      attemptsByKey.delete(oldestKey);
    }
  }

  return {
    /** Records an attempt for `key` and reports whether it is within the limits. */
    check(key: string): RateLimitResult {
      const now = Date.now();

      globalAttempts = pruneOld(globalAttempts, now);
      if (globalAttempts.length >= maxGlobal) {
        return { allowed: false, retryAfterSeconds: retryAfter(globalAttempts[0], now) };
      }

      const recent = pruneOld(attemptsByKey.get(key) ?? [], now);
      if (recent.length >= maxPerKey) {
        attemptsByKey.set(key, recent);
        return { allowed: false, retryAfterSeconds: retryAfter(recent[0], now) };
      }

      recent.push(now);
      attemptsByKey.set(key, recent);
      globalAttempts.push(now);
      evictIfNeeded(now);
      return { allowed: true, retryAfterSeconds: 0, recordedAt: now };
    },

    /**
     * Clears a key's attempts — call on success WHEN the action should not be
     * self-penalising (e.g. login). Also undoes this attempt's contribution to the
     * GLOBAL backstop, so the backstop effectively counts only FAILED attempts.
     *
     * Pass `recordedAt` (from the `check` result) so THIS attempt's exact timestamp
     * is removed. Using `pop()` would remove the NEWEST entry — under concurrency
     * (an `await` between check and reset) that can be a DIFFERENT request's
     * timestamp, corrupting the window. Removing the exact value keeps the retained
     * window equal to the real remaining (failed) attempts.
     *
     * NOTE: an endpoint that rate-limits the ACTION itself (e.g. invoice create)
     * must NOT call this on success — otherwise the limit is meaningless.
     */
    reset(key: string, recordedAt?: number): void {
      attemptsByKey.delete(key);
      if (recordedAt === undefined) return;
      const index = globalAttempts.indexOf(recordedAt);
      if (index !== -1) globalAttempts.splice(index, 1);
    },

    /** Test helper: clears all state (per-key and global) for this limiter. */
    resetAll(): void {
      attemptsByKey.clear();
      globalAttempts = [];
    },
  };
}

/** Login brute-force limiter: per client IP, 10 / 15 min, global 200 / 15 min. */
export const MAX_ATTEMPTS_PER_KEY = 10;
export const MAX_ATTEMPTS_GLOBAL = 200;
export const loginRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxPerKey: MAX_ATTEMPTS_PER_KEY,
  maxGlobal: MAX_ATTEMPTS_GLOBAL,
});

/**
 * Invoice-create abuse limiter: per authenticated user, 30 / min, global 600 / min.
 * The create action is throttled itself, so success does NOT reset the counter.
 */
export const INVOICE_CREATE_MAX_PER_KEY = 30;
export const INVOICE_CREATE_MAX_GLOBAL = 600;
export const invoiceCreateRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 60 * 1000,
  maxPerKey: INVOICE_CREATE_MAX_PER_KEY,
  maxGlobal: INVOICE_CREATE_MAX_GLOBAL,
});

// Backward-compatible bindings for the login route + existing tests.
export const checkRateLimit = loginRateLimiter.check;
export const resetRateLimit = loginRateLimiter.reset;
export const resetAllRateLimits = loginRateLimiter.resetAll;
