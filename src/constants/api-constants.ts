/**
 * Upstream 101 Digital API endpoint PATHS (appended to the base URLs resolved in
 * `libs/upstream-client.ts`). Centralized so a path/version change happens in one
 * place and no route is a magic string. These are paths only — never secrets.
 *
 * `server-only` ENFORCES (not just by convention) that the upstream topology never
 * lands in the browser bundle: any client-component import fails the build.
 *
 * Full URL = `${getAuthBaseUrl()|getApiBaseUrl()}${UPSTREAM_ENDPOINTS.X}`.
 */
import "server-only";

export const UPSTREAM_ENDPOINTS = {
  /** OAuth2 token endpoint (WSO2 identity server) — password + refresh grants. */
  OAUTH_TOKEN: "/t/101digital.core/oauth2/token",
  /** Logged-in user's profile + memberships (source of the org token). */
  USER_PROFILE: "/membership-service/1.0.0/users/me",
  /** Invoice list / create. */
  INVOICES: "/invoice-service/1.0.0/invoices",
} as const;
