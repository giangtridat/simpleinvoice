/**
 * Central registry of error codes and USER-FACING messages.
 *
 * Single source of truth for everything shown to the user. Rules:
 *  - Never hardcode a user-facing string in a component, page-action, or route
 *    handler — reference a code here instead.
 *  - Messages are safe and generic: they must not leak upstream/internal detail
 *    or enable user enumeration (security-checklist §3 and §7).
 *  - `code` is stable and machine-usable (logging, tests, client branching);
 *    `message` is the human text and may be localised later without touching code.
 */

export const ERROR_CODES = {
  UNKNOWN: "UNKNOWN",
  NETWORK_ERROR: "NETWORK_ERROR",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  SESSION_EXPIRED: "SESSION_EXPIRED",
  FORBIDDEN: "FORBIDDEN",
  VALIDATION_FAILED: "VALIDATION_FAILED",
  NOT_FOUND: "NOT_FOUND",
  RATE_LIMITED: "RATE_LIMITED",
  UPSTREAM_UNAVAILABLE: "UPSTREAM_UNAVAILABLE",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** User-facing text for each error code. Keep generic and non-revealing. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ERROR_CODES.UNKNOWN]: "Something went wrong. Please try again.",
  [ERROR_CODES.NETWORK_ERROR]: "Cannot reach the server. Check your connection and try again.",
  [ERROR_CODES.UNAUTHENTICATED]: "Please sign in to continue.",
  [ERROR_CODES.INVALID_CREDENTIALS]: "Invalid username or password.",
  [ERROR_CODES.SESSION_EXPIRED]: "Your session has expired. Please sign in again.",
  [ERROR_CODES.FORBIDDEN]: "You do not have permission to perform this action.",
  [ERROR_CODES.VALIDATION_FAILED]: "Please check the highlighted fields and try again.",
  [ERROR_CODES.NOT_FOUND]: "The requested resource was not found.",
  [ERROR_CODES.RATE_LIMITED]: "Too many attempts. Please wait a moment and try again.",
  [ERROR_CODES.UPSTREAM_UNAVAILABLE]:
    "The service is temporarily unavailable. Please try again later.",
};

/** User-facing success messages, kept here so all UI copy lives in one place. */
export const SUCCESS_MESSAGES = {
  INVOICE_CREATED: "Invoice created successfully.",
  LOGGED_OUT: "You have been signed out.",
} as const;

export function getErrorMessage(code: ErrorCode): string {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN;
}

/** Maps an upstream/HTTP status onto a safe error code for the BFF normalizer. */
export function errorCodeForHttpStatus(status: number | undefined): ErrorCode {
  switch (status) {
    case 400:
    case 422:
      return ERROR_CODES.VALIDATION_FAILED;
    case 401:
      return ERROR_CODES.UNAUTHENTICATED;
    case 403:
      return ERROR_CODES.FORBIDDEN;
    case 404:
      return ERROR_CODES.NOT_FOUND;
    case 429:
      return ERROR_CODES.RATE_LIMITED;
    default:
      if (status && status >= 500) {
        return ERROR_CODES.UPSTREAM_UNAVAILABLE;
      }
      return status ? ERROR_CODES.UNKNOWN : ERROR_CODES.NETWORK_ERROR;
  }
}
