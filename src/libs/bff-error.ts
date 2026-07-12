/**
 * Maps an upstream/axios error to a SAFE BFF Response for a data endpoint. Never
 * forwards upstream text (security-checklist §3): the body is a generic
 * `{ error: { code, message } }` from the message registry.
 *
 * NOTE: for the LOGIN failure path use the explicit INVALID_CREDENTIALS response
 * instead (see the login route + authentication memory) — this helper is for
 * authenticated data endpoints (invoices, etc.).
 */
import { AxiosError } from "axios";

import { HTTP_STATUS } from "@/constants/http-constants";
import {
  ERROR_CODES,
  errorCodeForHttpStatus,
  getErrorMessage,
  type ErrorCode,
} from "@/constants/message-constants";

function jsonError(code: ErrorCode, status: number): Response {
  return Response.json({ error: { code, message: getErrorMessage(code) } }, { status });
}

/**
 * True when the upstream rejected OUR token (401/403) → the stored session is no
 * longer usable. The route uses this to CLEAR the session cookie before replying,
 * so the client's redirect to /login sticks (a still-decryptable-but-dead cookie
 * would otherwise let the proxy bounce the user straight back → redirect loop).
 */
export function isUpstreamAuthError(error: unknown): boolean {
  const status = error instanceof AxiosError ? error.response?.status : undefined;
  return status === HTTP_STATUS.UNAUTHORIZED || status === HTTP_STATUS.FORBIDDEN;
}

export function bffErrorResponse(error: unknown): Response {
  const status = error instanceof AxiosError ? error.response?.status : undefined;

  // An upstream 401/403 means OUR session token is no longer accepted → tell the
  // client to re-authenticate rather than surfacing an opaque error.
  if (status === HTTP_STATUS.UNAUTHORIZED || status === HTTP_STATUS.FORBIDDEN) {
    return jsonError(ERROR_CODES.SESSION_EXPIRED, HTTP_STATUS.UNAUTHORIZED);
  }

  const code = errorCodeForHttpStatus(status);
  // Pass through a client-error status (4xx); collapse 5xx/network to 503.
  const outStatus =
    status && status >= HTTP_STATUS.BAD_REQUEST && status < HTTP_STATUS.INTERNAL_SERVER_ERROR
      ? status
      : HTTP_STATUS.SERVICE_UNAVAILABLE;
  return jsonError(code, outStatus);
}
