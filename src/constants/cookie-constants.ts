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
 * Upper bound (seconds) for the session cookie lifetime.
 *
 * Phase 1 MUST set the real `maxAge` from the upstream token's `expires_in` so
 * the cookie never outlives the access token; this constant is only the fallback
 * used when `expires_in` is absent, and a hard cap the derived value is clamped
 * to. See buildSessionCookieOptions().
 */
export const SESSION_FALLBACK_MAX_AGE_SECONDS = 60 * 60;

/**
 * Builds the cookie options, deriving `maxAge` from the token lifetime when
 * available and clamping it to the fallback cap.
 */
export function buildSessionCookieOptions(tokenLifetimeSeconds?: number) {
  const maxAge =
    tokenLifetimeSeconds && tokenLifetimeSeconds > 0
      ? Math.min(tokenLifetimeSeconds, SESSION_FALLBACK_MAX_AGE_SECONDS)
      : SESSION_FALLBACK_MAX_AGE_SECONDS;

  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  } as const;
}
