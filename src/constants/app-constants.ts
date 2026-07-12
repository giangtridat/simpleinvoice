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
  PROFILE: "/profile",
} as const;

/** Internal BFF endpoints — the ONLY endpoints the browser is allowed to call. */
export const BFF_API_ROUTES = {
  LOGIN: "/api/auth/login",
  LOGOUT: "/api/auth/logout",
  SESSION: "/api/auth/session",
  INVOICES: "/api/invoices",
  PROFILE: "/api/profile",
  /** Unauthenticated liveness probe (used by the E2E web server readiness check). */
  HEALTH: "/api/health",
} as const;

/**
 * Defaults for invoice list querying. Default sort is INVOICE_DATE (a DISPLAYED
 * column) so the list visibly reflects its order — CREATED_DATE sorts by a hidden
 * `createdAt` field, which looks unsorted in the table.
 */
export const INVOICE_LIST_DEFAULTS = {
  PAGE_NUMBER: 1,
  PAGE_SIZE: 10,
  SORT_BY: "INVOICE_DATE",
  ORDERING: "DESCENDING",
} as const;

/** Hard cap on pageSize so a caller can't request a huge page. */
export const INVOICE_PAGE_SIZE_MAX = 100;
/** Upper bound on pageNum so a caller can't request an absurd page index. */
export const INVOICE_PAGE_NUM_MAX = 1_000_000;
/** Max length of the free-text search keyword. */
export const INVOICE_KEYWORD_MAX_LENGTH = 100;

/** Browser-only query sentinel that distinguishes "all dates" from the default month. */
export const INVOICE_DATE_RANGE_QUERY = {
  KEY: "dateRange",
  ALL: "all",
} as const;

/**
 * Whitelisted sort fields — anything else (incl. a stale `CREATED_DATE` deep link)
 * falls back to the default. Only fields that map to a VISIBLE, sortable column are
 * offered, so the control can never desync from the table.
 */
export const INVOICE_SORT_FIELDS = ["INVOICE_DATE", "DUE_DATE"] as const;
export type InvoiceSortField = (typeof INVOICE_SORT_FIELDS)[number];

/** Whitelisted sort orderings. */
export const INVOICE_ORDERINGS = ["ASCENDING", "DESCENDING"] as const;
export type InvoiceOrdering = (typeof INVOICE_ORDERINGS)[number];

// Exact values the upstream invoice-service accepts (case-sensitive). Confirmed
// against the sandbox: an invalid status is rejected with
// "The status should match the data list (Due,Overdue,Paid,Cancelled or Rejected)".
export const INVOICE_STATUSES = ["Due", "Overdue", "Paid", "Cancelled", "Rejected"] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Status-filter dropdown options ("" = no filter). */
export const INVOICE_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  ...INVOICE_STATUSES.map((status) => ({ value: status, label: status })),
] as const;

/**
 * Combined sort-dropdown options — each value encodes `field:ordering`, and every
 * field maps to a VISIBLE column so the table order is always evident.
 */
export const INVOICE_SORT_OPTIONS = [
  { value: "INVOICE_DATE:DESCENDING", label: "Sort: Invoice date (newest)" },
  { value: "INVOICE_DATE:ASCENDING", label: "Sort: Invoice date (oldest)" },
  { value: "DUE_DATE:ASCENDING", label: "Sort: Due date (earliest)" },
  { value: "DUE_DATE:DESCENDING", label: "Sort: Due date (latest)" },
] as const;

/**
 * localStorage key used to broadcast auth events across tabs. Writing to it
 * fires a `storage` event in OTHER tabs of the same origin, so a logout in one
 * tab can log the others out. The value carries only "logout"/"login" + a
 * timestamp — never any token.
 */
export const AUTH_SYNC_STORAGE_KEY = "si-auth-sync";
export const AUTH_SYNC_EVENTS = { LOGOUT: "logout", LOGIN: "login" } as const;
