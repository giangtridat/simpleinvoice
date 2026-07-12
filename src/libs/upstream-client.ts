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

/** Reads a required server env var, throwing a redacted error if it is missing. */
function requireServerEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required server environment variable: ${name}`);
  }
  return value;
}

/** 101 Digital identity server (WSO2) base URL — for the OAuth2 token exchange. */
export function getAuthBaseUrl(): string {
  return requireServerEnv("AUTH_BASE_URL");
}

/** 101 Digital API gateway base URL — membership-service and invoice-service. */
export function getApiBaseUrl(): string {
  return requireServerEnv("API_BASE_URL");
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
