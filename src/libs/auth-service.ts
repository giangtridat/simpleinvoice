/**
 * SERVER-ONLY authentication service. Performs the upstream calls that make up a
 * login and returns a ready-to-seal SessionPayload:
 *   1. OAuth2 password-grant token exchange (WSO2 identity server).
 *   2. GET /users/me to obtain the org token + organisation id.
 *
 * Also exposes `refreshSession` — an OAuth2 refresh-token exchange used to renew
 * an expired access token WITHOUT forcing the user to re-login.
 *
 * `authenticate` throws `AuthError` on any failure — the caller maps that to a
 * GENERIC INVALID_CREDENTIALS response (never leak upstream detail / user
 * existence). `refreshSession` never throws: it returns null on any failure so
 * the caller can fall back to clearing the session.
 */
import "server-only";

import { AxiosError } from "axios";

import { UPSTREAM_ENDPOINTS } from "@/constants/api-constants";
import { HTTP_STATUS } from "@/constants/http-constants";
import type { SessionPayload } from "@/shared/type";

import {
  getApiBaseUrl,
  getAuthBaseUrl,
  getClientId,
  getClientSecret,
  upstreamApiClient,
  UpstreamUnavailableError,
} from "./upstream-client";

/** Bad credentials (upstream 400/401/403). Maps to a GENERIC 401 for the client. */
export class AuthError extends Error {}

// Re-exported so the login route can `import { UpstreamUnavailableError }` from
// one place. A single definition (in upstream-client) means missing base URLs
// AND missing client credentials are classified identically → 503, not 401.
export { UpstreamUnavailableError };

const DEFAULT_TOKEN_LIFETIME_SECONDS = 60 * 60;

/** 400/401/403 from upstream → bad credentials; anything else → upstream problem. */
function classifyUpstreamError(error: unknown, context: string): Error {
  if (error instanceof AxiosError) {
    const status = error.response?.status;
    if (
      status === HTTP_STATUS.BAD_REQUEST ||
      status === HTTP_STATUS.UNAUTHORIZED ||
      status === HTTP_STATUS.FORBIDDEN
    ) {
      return new AuthError(`${context}: rejected (${status})`);
    }
  }
  return new UpstreamUnavailableError(`${context}: upstream error`);
}

/** Reads memberships defensively — the wrapper shape may be `{data:{…}}` or flat. */
function extractMembership(meResponseData: unknown): { token?: string; organisationId?: string } {
  const root = (meResponseData ?? {}) as Record<string, unknown>;
  const body = (root.data ?? root) as Record<string, unknown>;
  const memberships = Array.isArray(body.memberships) ? body.memberships : [];
  const first = (memberships[0] ?? {}) as Record<string, unknown>;
  return {
    token: typeof first.token === "string" ? first.token : undefined,
    organisationId:
      typeof first.organisationId === "string"
        ? first.organisationId
        : typeof body.organisationId === "string"
          ? body.organisationId
          : undefined,
  };
}

function extractUserName(meResponseData: unknown, fallback: string): string {
  const root = (meResponseData ?? {}) as Record<string, unknown>;
  const body = (root.data ?? root) as Record<string, unknown>;
  const first = typeof body.firstName === "string" ? body.firstName : "";
  const last = typeof body.lastName === "string" ? body.lastName : "";
  const full = `${first} ${last}`.trim();
  return full || fallback;
}

/** The stable upstream user id (UUID) — non-PII, used for audit logging. */
function extractUserId(meResponseData: unknown): string {
  const root = (meResponseData ?? {}) as Record<string, unknown>;
  const body = (root.data ?? root) as Record<string, unknown>;
  return typeof body.userId === "string" ? body.userId : "";
}

/** A positive `expires_in`, else the default (so the cookie never outlives the token). */
function toLifetimeSeconds(expiresIn: unknown): number {
  return typeof expiresIn === "number" && expiresIn > 0
    ? expiresIn
    : DEFAULT_TOKEN_LIFETIME_SECONDS;
}

/**
 * Given a fresh access token (from either grant), fetches /users/me to resolve the
 * org token + profile and assembles the sealed-ready SessionPayload. Shared by
 * login and refresh so both produce an identical, complete session — including a
 * FRESH org token, which has its own expiry and must be renewed on refresh too.
 */
async function buildSessionFromAccessToken(
  accessToken: string,
  refreshToken: string,
  expiresIn: unknown,
  fallbackUserName: string,
): Promise<SessionPayload> {
  const apiBaseUrl = getApiBaseUrl();

  let meResponseData: unknown;
  try {
    const meResponse = await upstreamApiClient.get(
      `${apiBaseUrl}${UPSTREAM_ENDPOINTS.USER_PROFILE}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    meResponseData = meResponse.data;
  } catch (error) {
    throw classifyUpstreamError(error, "Fetching user profile");
  }

  const { token: orgToken, organisationId } = extractMembership(meResponseData);
  if (!orgToken) throw new AuthError("No org token in membership response");

  // Fail closed on a missing userId: it is the stable non-PII identity used for
  // audit logging (L14) AND the per-user create rate-limit key. An empty id would
  // collapse every such user onto one shared bucket (cross-user throttle/DoS) and
  // write useless audit rows, so a session must never carry an empty identity.
  const userId = extractUserId(meResponseData);
  if (!userId) throw new AuthError("No userId in profile response");

  return {
    userId,
    accessToken,
    refreshToken,
    orgToken,
    organisationId: organisationId ?? "",
    userName: extractUserName(meResponseData, fallbackUserName),
    expiresAt: Math.floor(Date.now() / 1000) + toLifetimeSeconds(expiresIn),
  };
}

export async function authenticate(username: string, password: string): Promise<SessionPayload> {
  // Resolve config FIRST (all via upstream-client) so a missing env var surfaces
  // as UpstreamUnavailableError (→ 503), never mistaken for a credential failure.
  const authBaseUrl = getAuthBaseUrl();
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  let accessToken: string;
  let refreshToken = "";
  let expiresIn: unknown;
  try {
    const tokenResponse = await upstreamApiClient.post(
      `${authBaseUrl}${UPSTREAM_ENDPOINTS.OAUTH_TOKEN}`,
      new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "password",
        scope: "openid",
        username,
        password,
      }).toString(),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } },
    );
    accessToken = tokenResponse.data?.access_token;
    if (typeof tokenResponse.data?.refresh_token === "string") {
      refreshToken = tokenResponse.data.refresh_token;
    }
    expiresIn = tokenResponse.data?.expires_in;
  } catch (error) {
    throw classifyUpstreamError(error, "Token exchange");
  }

  if (typeof accessToken !== "string" || !accessToken) {
    throw new AuthError("No access_token in token response");
  }

  return buildSessionFromAccessToken(accessToken, refreshToken, expiresIn, username);
}

/**
 * Exchanges the session's refresh token for a fresh access token (and rotated
 * refresh token) and rebuilds a full session. Returns null on any failure so the
 * caller clears the session and forces a re-login. Never throws.
 */
export async function refreshSession(session: SessionPayload): Promise<SessionPayload | null> {
  if (!session.refreshToken) return null;

  let accessToken: unknown;
  let refreshToken = session.refreshToken;
  let expiresIn: unknown;
  try {
    const tokenResponse = await upstreamApiClient.post(
      `${getAuthBaseUrl()}${UPSTREAM_ENDPOINTS.OAUTH_TOKEN}`,
      new URLSearchParams({
        client_id: getClientId(),
        client_secret: getClientSecret(),
        grant_type: "refresh_token",
        refresh_token: session.refreshToken,
      }).toString(),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } },
    );
    accessToken = tokenResponse.data?.access_token;
    // The upstream rotates the refresh token; keep the new one, fall back to the
    // old one only if the response omits it.
    if (typeof tokenResponse.data?.refresh_token === "string") {
      refreshToken = tokenResponse.data.refresh_token;
    }
    expiresIn = tokenResponse.data?.expires_in;
  } catch {
    return null;
  }

  if (typeof accessToken !== "string" || !accessToken) return null;

  try {
    return await buildSessionFromAccessToken(
      accessToken,
      refreshToken,
      expiresIn,
      session.userName,
    );
  } catch {
    return null;
  }
}
