/**
 * SERVER-ONLY upstream HTTP layer for the 101 Digital services.
 *
 * The `server-only` import below is the real enforcement of the BFF boundary:
 * if any client component (directly or transitively) imports this module, the
 * build FAILS. That guarantees upstream tokens/credentials can never reach the
 * browser bundle. Browser code must use `bffApiClient` from ./api-handler.
 */
import "server-only";

import axios from "axios";

import type { SessionPayload } from "@/shared/type";

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * The upstream is unreachable/erroring, or the server is MISCONFIGURED (a missing
 * env var). Distinct from a credential failure so the client gets "service
 * unavailable" (503) instead of the misleading "invalid credentials". Defined
 * here so config resolution and HTTP both classify config problems the same way.
 */
export class UpstreamUnavailableError extends Error {}

/** Reads a required server env var; a missing one is a config problem (→ 503). */
function requireServerEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new UpstreamUnavailableError(`Missing required server env var: ${name}`);
  }
  return value;
}

/** One or more trailing slashes (stripped from a base URL). */
const TRAILING_SLASH_PATTERN = /\/+$/;

/**
 * A base URL with any trailing slash removed, so composing `${base}${endpoint}`
 * (endpoints start with `/`) never produces a double slash if an operator sets
 * `API_BASE_URL=https://…/` in the environment.
 */
function requireBaseUrl(name: string): string {
  return requireServerEnv(name).replace(TRAILING_SLASH_PATTERN, "");
}

/** 101 Digital identity server (WSO2) base URL — for the OAuth2 token exchange. */
export function getAuthBaseUrl(): string {
  return requireBaseUrl("AUTH_BASE_URL");
}

/** 101 Digital API gateway base URL — membership-service and invoice-service. */
export function getApiBaseUrl(): string {
  return requireBaseUrl("API_BASE_URL");
}

/** OAuth2 client id (sandbox app credential). */
export function getClientId(): string {
  return requireServerEnv("CLIENT_ID");
}

/** OAuth2 client secret (sandbox app credential) — server-only. */
export function getClientSecret(): string {
  return requireServerEnv("CLIENT_SECRET");
}

/**
 * Axios instance for the API gateway. `baseURL` is resolved lazily per call so
 * that importing this module never throws at build time when env is absent.
 */
export const upstreamApiClient = axios.create({ timeout: DEFAULT_TIMEOUT_MS });

/** Builds the auth headers every invoice-service call requires. */
export function buildUpstreamAuthHeaders(session: SessionPayload): Record<string, string> {
  return {
    Authorization: `Bearer ${session.accessToken}`,
    "org-token": session.orgToken,
  };
}
