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
import { HTTP_STATUS } from "./http-constants";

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
    "A system error occurred. Please try again later, or contact support if it persists.",
};

/** User-facing success messages, kept here so all UI copy lives in one place. */
export const SUCCESS_MESSAGES = {
  INVOICE_CREATED: "Invoice created successfully.",
  LOGGED_OUT: "You have been signed out.",
} as const;

/** Minimum password length enforced by client + server validation. */
export const MIN_PASSWORD_LENGTH = 6;

/**
 * Per-field validation messages. These live here (not inline) because they are
 * returned by the BFF in the error response `fields` — i.e. API-surfaced,
 * security-relevant copy, same class as ERROR_MESSAGES. Static presentational
 * labels (field labels, button text, page titles) stay inline in their component.
 */
export const VALIDATION_MESSAGES = {
  USERNAME_REQUIRED: "Username is required.",
  PASSWORD_REQUIRED: "Password is required.",
  PASSWORD_TOO_SHORT: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
} as const;

export function getErrorMessage(code: ErrorCode): string {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN;
}

/** Maps an upstream/HTTP status onto a safe error code for the BFF normalizer. */
export function errorCodeForHttpStatus(status: number | undefined): ErrorCode {
  switch (status) {
    case HTTP_STATUS.BAD_REQUEST:
    case HTTP_STATUS.UNPROCESSABLE_ENTITY:
      return ERROR_CODES.VALIDATION_FAILED;
    case HTTP_STATUS.UNAUTHORIZED:
      return ERROR_CODES.UNAUTHENTICATED;
    case HTTP_STATUS.FORBIDDEN:
      return ERROR_CODES.FORBIDDEN;
    case HTTP_STATUS.NOT_FOUND:
      return ERROR_CODES.NOT_FOUND;
    case HTTP_STATUS.TOO_MANY_REQUESTS:
      return ERROR_CODES.RATE_LIMITED;
    default:
      if (status && status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
        return ERROR_CODES.UPSTREAM_UNAVAILABLE;
      }
      return status ? ERROR_CODES.UNKNOWN : ERROR_CODES.NETWORK_ERROR;
  }
}
