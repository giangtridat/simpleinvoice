/**
 * Shared domain types. Types specific to a single component/page belong next
 * to that component — only cross-cutting types live here.
 */

/** Decrypted content of the httpOnly session cookie (server-side only). */
export interface SessionPayload {
  accessToken: string;
  orgToken: string;
  organisationId: string;
  userName: string;
  /** Unix epoch (seconds) the upstream access token expires at. */
  expiresAt: number;
}

/** Standard error shape every BFF endpoint returns to the browser. */
export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

export interface PaginatedResponse<TItem> {
  data: TItem[];
  paging: {
    pageNumber: number;
    pageSize: number;
    totalRecords: number;
  };
}
