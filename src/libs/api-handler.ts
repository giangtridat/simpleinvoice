/**
 * Browser-facing HTTP layer.
 *
 * `bffApiClient` is used by BROWSER code and only ever calls our own Next.js BFF
 * endpoints (`/api/...`). It never sees or sends upstream tokens; authentication
 * rides on the httpOnly session cookie.
 *
 * The SERVER-side upstream client (which talks to 101 Digital and attaches the
 * Authorization / org-token headers) lives in `./upstream-client.ts`, which is
 * guarded by a `server-only` import so it can never be pulled into the browser
 * bundle. Keep the two trust boundaries in separate modules.
 */
import axios, { AxiosError } from "axios";

import {
  ERROR_CODES,
  errorCodeForHttpStatus,
  getErrorMessage,
} from "@/constants/message-constants";
import type { ApiErrorResponse } from "@/shared/type";

const DEFAULT_TIMEOUT_MS = 15_000;

/** Browser → our own BFF endpoints. Cookie-based auth, no tokens. */
export const bffApiClient = axios.create({
  baseURL: "/",
  timeout: DEFAULT_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

/**
 * Normalizes any axios/unknown error into the shared ApiErrorResponse shape.
 * The code + message come from the central registry (message-constants.ts) — we
 * deliberately never forward the upstream error text, which can leak internal
 * details or enable user enumeration on login (security-checklist §3 and §7).
 */
export function toApiError(error: unknown): ApiErrorResponse {
  const code =
    error instanceof AxiosError
      ? errorCodeForHttpStatus(error.response?.status)
      : ERROR_CODES.UNKNOWN;

  return { error: { code, message: getErrorMessage(code) } };
}
