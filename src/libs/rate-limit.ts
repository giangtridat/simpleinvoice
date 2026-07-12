/**
 * In-memory sliding-window rate limiter for login. Two layers:
 *  - per-key (per client IP): the normal brute-force limit.
 *  - GLOBAL backstop: a cap on total attempts across ALL keys in the window, so
 *    an attacker who rotates the client IP (e.g. by spoofing X-Forwarded-For —
 *    see request-security.ts) still can't exceed a bounded number of attempts.
 *
 * Memory is bounded: empty keys are evicted and the key map is hard-capped, so
 * key rotation cannot grow the map without limit.
 *
 * LIMITATION (fine for this assessment; document if productionised): state is
 * per-process and resets on restart — a multi-instance deployment needs a shared
 * store (e.g. Redis) for both layers.
 */
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
/** Per-client-IP attempts allowed per window. */
export const MAX_ATTEMPTS_PER_KEY = 10;
/** Backstop across ALL keys per window — bounds IP-rotation attacks. */
export const MAX_ATTEMPTS_GLOBAL = 200;
const MAX_TRACKED_KEYS = 10_000;

const attemptsByKey = new Map<string, number[]>();
let globalAttempts: number[] = [];

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds the caller should wait before retrying (0 when allowed). */
  retryAfterSeconds: number;
  /**
   * The exact timestamp this attempt recorded in the global window (present only
   * when `allowed`). Pass it back to `resetRateLimit` on success so the RIGHT
   * entry is removed — see the note there.
   */
  recordedAt?: number;
}

function pruneOld(timestamps: number[], now: number): number[] {
  return timestamps.filter((at) => now - at < WINDOW_MS);
}

function retryAfter(oldest: number, now: number): number {
  return Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
}

/** Bounds memory: drop empty keys and hard-cap the number of tracked keys. */
function evictIfNeeded(now: number): void {
  if (attemptsByKey.size <= MAX_TRACKED_KEYS) return;
  // Reclaim keys whose attempts have ALL aged out of the window.
  for (const [key, timestamps] of attemptsByKey) {
    if (pruneOld(timestamps, now).length === 0) attemptsByKey.delete(key);
  }
  // Still over cap → drop oldest-inserted keys (Map preserves insertion order).
  while (attemptsByKey.size > MAX_TRACKED_KEYS) {
    const oldestKey = attemptsByKey.keys().next().value;
    if (oldestKey === undefined) break;
    attemptsByKey.delete(oldestKey);
  }
}

/** Records an attempt for `key` and reports whether it is within the limits. */
export function checkRateLimit(key: string): RateLimitResult {
  const now = Date.now();

  globalAttempts = pruneOld(globalAttempts, now);
  if (globalAttempts.length >= MAX_ATTEMPTS_GLOBAL) {
    return { allowed: false, retryAfterSeconds: retryAfter(globalAttempts[0], now) };
  }

  const recent = pruneOld(attemptsByKey.get(key) ?? [], now);
  if (recent.length >= MAX_ATTEMPTS_PER_KEY) {
    attemptsByKey.set(key, recent);
    return { allowed: false, retryAfterSeconds: retryAfter(recent[0], now) };
  }

  recent.push(now);
  attemptsByKey.set(key, recent);
  globalAttempts.push(now);
  evictIfNeeded(now);
  return { allowed: true, retryAfterSeconds: 0, recordedAt: now };
}

/**
 * Clears a key's attempts — call on successful login so it isn't penalised. Also
 * undoes this attempt's contribution to the GLOBAL backstop, so the backstop
 * effectively counts only FAILED attempts: a burst of legitimate successful
 * logins can't exhaust the global quota and false-block everyone.
 *
 * Pass `recordedAt` (from the `checkRateLimit` result) so THIS attempt's exact
 * timestamp is removed. Using `pop()` would remove the NEWEST entry — under
 * concurrent logins (there is an `await authenticate` between check and reset) that
 * can be a DIFFERENT request's timestamp, corrupting the window (its `retryAfter`
 * and when entries age out). Removing the exact value keeps the retained window
 * equal to the real remaining (failed) attempts.
 */
export function resetRateLimit(key: string, recordedAt?: number): void {
  attemptsByKey.delete(key);
  if (recordedAt === undefined) return;
  const index = globalAttempts.indexOf(recordedAt);
  if (index !== -1) globalAttempts.splice(index, 1);
}

/** Test helper: clears all rate-limit state (per-key and global). */
export function resetAllRateLimits(): void {
  attemptsByKey.clear();
  globalAttempts = [];
}
