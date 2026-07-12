/**
 * Cookie names and attributes used by the BFF session layer.
 *
 * SECURITY: the session cookie carries a JWE-ENCRYPTED payload containing the
 * upstream access_token and org_token. Encryption (JWE) is required rather than
 * a signed-only JWT/JWS because the payload holds real credentials: a signed
 * token's payload is readable by anyone who sees the cookie value, whereas JWE
 * is unreadable without SESSION_SECRET. The cookie must ALWAYS be httpOnly,
 * secure (in production) and SameSite=Lax. Never store tokens in
 * localStorage/sessionStorage or in a readable cookie.
 */

export const SESSION_COOKIE_NAME = "si_session";

/**
 * Session lifetime (seconds) — the cookie `maxAge` AND the JWE `exp`.
 *
 * IMPORTANT: this is DECOUPLED from the access token's `expires_in` (1h). The
 * access token is short-lived and renewed on demand via the refresh token
 * (`callWithSession`); if the cookie died with the access token, the refresh
 * token could NEVER be used for a normal expiry — the session would end after 1h.
 * So the session lives as long as we let the refresh token keep working. It's a
 * SLIDING window: each `setSession` (login and every silent refresh) resets it,
 * giving an ~8h idle timeout. The upstream refresh token's own expiry is the
 * ultimate bound — when it dies, the next refresh fails and the user re-logs in.
 *
 * SECURITY/POLICY: 8h is a sensible default idle timeout for this assessment.
 * Tune per the bank's session policy (shorter = more secure; consider an absolute
 * cap in addition to this sliding idle timeout).
 */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

/** Cookie options. `maxAge` is the fixed session lifetime (see above). */
export function buildSessionCookieOptions(maxAge: number = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  } as const;
}
