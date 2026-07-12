/**
 * Application-wide constants, grouped by domain.
 * Add new constant groups as separate exported objects — never loose values.
 */

export const APP_NAME = "SimpleInvoice";

/** Routes rendered by the App Router. Keep in sync with `src/app`. */
export const APP_ROUTES = {
  LOGIN: "/login",
  INVOICE_LIST: "/invoices",
  INVOICE_CREATE: "/invoices/create",
} as const;

/** Internal BFF endpoints — the ONLY endpoints the browser is allowed to call. */
export const BFF_API_ROUTES = {
  LOGIN: "/api/auth/login",
  LOGOUT: "/api/auth/logout",
  SESSION: "/api/auth/session",
  INVOICES: "/api/invoices",
  /** Unauthenticated liveness probe (used by the E2E web server readiness check). */
  HEALTH: "/api/health",
} as const;

/** Defaults for invoice list querying (mirrors invoice-service parameters). */
export const INVOICE_LIST_DEFAULTS = {
  PAGE_NUMBER: 1,
  PAGE_SIZE: 10,
  SORT_BY: "CREATED_DATE",
  ORDERING: "DESCENDING",
} as const;

export const INVOICE_STATUSES = ["Draft", "Submitted", "Overdue", "Paid"] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/**
 * localStorage key used to broadcast auth events across tabs. Writing to it
 * fires a `storage` event in OTHER tabs of the same origin, so a logout in one
 * tab can log the others out. The value carries only "logout"/"login" + a
 * timestamp — never any token.
 */
export const AUTH_SYNC_STORAGE_KEY = "si-auth-sync";
export const AUTH_SYNC_EVENTS = { LOGOUT: "logout", LOGIN: "login" } as const;
