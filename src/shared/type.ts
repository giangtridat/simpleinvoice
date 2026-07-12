/**
 * Shared domain types. Types specific to a single component/page belong next
 * to that component — only cross-cutting types live here.
 */

/** Decrypted content of the httpOnly session cookie (server-side only). */
export interface SessionPayload {
  /** Stable upstream user id (UUID). Non-PII — used for audit logging, not the name. */
  userId: string;
  accessToken: string;
  /**
   * OAuth2 refresh token. Server-only (never leaves the JWE cookie). Used to
   * silently mint a new access token when the current one is rejected, so a
   * 1-hour access-token lifetime doesn't force the user to re-login. The upstream
   * ROTATES this on every refresh, so the session must be re-sealed with the new
   * value each time.
   */
  refreshToken: string;
  orgToken: string;
  organisationId: string;
  userName: string;
  /** Unix epoch (seconds) the upstream access token expires at. */
  expiresAt: number;
}

/** Standard error shape every BFF endpoint returns to the browser. */
export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
}
