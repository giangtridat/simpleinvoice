/**
 * SERVER-ONLY authentication service. Performs the two upstream calls that make
 * up a login and returns a ready-to-seal SessionPayload:
 *   1. OAuth2 password-grant token exchange (WSO2 identity server).
 *   2. GET /users/me to obtain the org token + organisation id.
 *
 * Throws `AuthError` on any failure — the caller maps that to a GENERIC
 * INVALID_CREDENTIALS response (never leak upstream detail / user existence).
 */
import "server-only";

import { AxiosError } from "axios";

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

export async function authenticate(username: string, password: string): Promise<SessionPayload> {
  // Resolve config FIRST (all via upstream-client) so a missing env var surfaces
  // as UpstreamUnavailableError (→ 503), never mistaken for a credential failure.
  const authBaseUrl = getAuthBaseUrl();
  const apiBaseUrl = getApiBaseUrl();
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  let accessToken: string;
  let tokenLifetimeSeconds = DEFAULT_TOKEN_LIFETIME_SECONDS;
  try {
    const tokenResponse = await upstreamApiClient.post(
      `${authBaseUrl}/t/101digital.core/oauth2/token`,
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
    // Only trust a positive numeric expires_in; a missing/zero/negative value
    // falls back to the default so the cookie never outlives an expired token.
    const expiresIn = tokenResponse.data?.expires_in;
    if (typeof expiresIn === "number" && expiresIn > 0) {
      tokenLifetimeSeconds = expiresIn;
    }
  } catch (error) {
    throw classifyUpstreamError(error, "Token exchange");
  }

  if (typeof accessToken !== "string" || !accessToken) {
    throw new AuthError("No access_token in token response");
  }

  let meResponseData: unknown;
  try {
    const meResponse = await upstreamApiClient.get(
      `${apiBaseUrl}/membership-service/1.0.0/users/me`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    meResponseData = meResponse.data;
  } catch (error) {
    throw classifyUpstreamError(error, "Fetching user profile");
  }

  const { token: orgToken, organisationId } = extractMembership(meResponseData);
  if (!orgToken) throw new AuthError("No org token in membership response");

  return {
    accessToken,
    orgToken,
    organisationId: organisationId ?? "",
    userName: extractUserName(meResponseData, username),
    expiresAt: Math.floor(Date.now() / 1000) + tokenLifetimeSeconds,
  };
}
