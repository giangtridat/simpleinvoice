/**
 * SERVER-ONLY orchestration for authenticated upstream calls with transparent
 * token renewal.
 *
 * `callWithSession` runs an upstream call; if it fails because our token was
 * rejected (401/403), it tries a single refresh-token exchange, re-seals the
 * session cookie with the fresh tokens, and retries the call ONCE. If the refresh
 * fails (or the retry still 401s), it clears the dead session cookie and rethrows,
 * so the route maps it to SESSION_EXPIRED and the client redirects to /login.
 *
 * This keeps every data route free of auth-renewal bookkeeping: they just wrap
 * their upstream call in `callWithSession`.
 */
import "server-only";

import type { SessionPayload } from "@/shared/type";

import { refreshSession } from "./auth-service";
import { isUpstreamAuthError } from "./bff-error";
import { clearSession, setSession } from "./session";

/**
 * In-flight refresh de-duplication (single-flight).
 *
 * The upstream ROTATES the refresh token on every exchange, so if two concurrent
 * requests (two tabs, rapid paging) both hit a 401 with the SAME stored refresh
 * token and each ran its own exchange, the first would invalidate the second's
 * token — the loser would fail, clear the cookie, and log the user out despite a
 * valid session existing. Keyed by the refresh token, concurrent callers await the
 * SAME exchange and receive the SAME new session, so exactly one grant is sent and
 * every caller succeeds. (Per-process, like the rate limiter — a multi-instance
 * deployment would need a shared coordinator; acceptable here.)
 */
const inFlightRefreshByToken = new Map<string, Promise<SessionPayload | null>>();

function refreshSessionOnce(session: SessionPayload): Promise<SessionPayload | null> {
  const key = session.refreshToken;
  const existing = inFlightRefreshByToken.get(key);
  if (existing) return existing;

  const pending = refreshSession(session).finally(() => {
    inFlightRefreshByToken.delete(key);
  });
  inFlightRefreshByToken.set(key, pending);
  return pending;
}

export async function callWithSession<TResult>(
  session: SessionPayload,
  call: (session: SessionPayload) => Promise<TResult>,
): Promise<TResult> {
  try {
    return await call(session);
  } catch (error) {
    if (!isUpstreamAuthError(error)) throw error;

    const refreshed = await refreshSessionOnce(session);
    if (!refreshed) {
      // Refresh not possible → the session is truly dead. Drop the cookie so the
      // client's /login redirect isn't bounced back by the proxy (redirect loop).
      await clearSession();
      throw error;
    }

    await setSession(refreshed);

    try {
      return await call(refreshed);
    } catch (retryError) {
      // A fresh token that is STILL rejected → give up and force re-login.
      if (isUpstreamAuthError(retryError)) await clearSession();
      throw retryError;
    }
  }
}
