/**
 * Pure parsing/serialization of the invoice-list query. Used by BOTH the server
 * route handler (the real whitelist/validation gate — never trust the client)
 * AND the client for URL state sync. No raw string is ever concatenated into an
 * upstream URL: everything goes through validated params + URLSearchParams.
 */
import {
  INVOICE_KEYWORD_MAX_LENGTH,
  INVOICE_LIST_DEFAULTS,
  INVOICE_ORDERINGS,
  INVOICE_PAGE_NUM_MAX,
  INVOICE_PAGE_SIZE_MAX,
  INVOICE_SORT_FIELDS,
  INVOICE_STATUSES,
  type InvoiceOrdering,
  type InvoiceSortField,
  type InvoiceStatus,
} from "@/constants/app-constants";
import type { InvoiceListParams } from "@/shared/invoice";

/** A minimal read interface satisfied by both URLSearchParams and ReadonlyURLSearchParams. */
interface QuerySource {
  get(key: string): string | null;
}

function toBoundedInt(raw: string | null, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function whitelist<T extends string>(raw: string | null, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(raw ?? "") ? (raw as T) : fallback;
}

/** Strict `YYYY-MM-DD` shape (a real calendar date is then checked via `Date`). */
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts only a real `YYYY-MM-DD` date; anything else → undefined (drops the filter). */
function parseIsoDate(raw: string | null): string | undefined {
  const value = raw?.trim();
  if (!value || !ISO_DATE_PATTERN.test(value)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : value;
}

/** Parses + validates the query into safe params (unknown/invalid values → defaults). */
export function parseInvoiceListQuery(source: QuerySource): InvoiceListParams {
  const statusRaw = source.get("status")?.trim();
  const status =
    statusRaw && (INVOICE_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as InvoiceStatus)
      : undefined;

  const keywordRaw = source.get("keyword")?.trim();
  const keyword = keywordRaw ? keywordRaw.slice(0, INVOICE_KEYWORD_MAX_LENGTH) : undefined;

  // Drop an inverted range (from > to) so it can't produce a confusing empty list.
  let fromDate = parseIsoDate(source.get("fromDate"));
  let toDate = parseIsoDate(source.get("toDate"));
  if (fromDate && toDate && fromDate > toDate) {
    fromDate = undefined;
    toDate = undefined;
  }

  return {
    pageNum: toBoundedInt(
      source.get("pageNum"),
      INVOICE_LIST_DEFAULTS.PAGE_NUMBER,
      1,
      INVOICE_PAGE_NUM_MAX,
    ),
    pageSize: toBoundedInt(
      source.get("pageSize"),
      INVOICE_LIST_DEFAULTS.PAGE_SIZE,
      1,
      INVOICE_PAGE_SIZE_MAX,
    ),
    sortBy: whitelist<InvoiceSortField>(
      source.get("sortBy"),
      INVOICE_SORT_FIELDS,
      INVOICE_LIST_DEFAULTS.SORT_BY,
    ),
    ordering: whitelist<InvoiceOrdering>(
      source.get("ordering"),
      INVOICE_ORDERINGS,
      INVOICE_LIST_DEFAULTS.ORDERING,
    ),
    status,
    keyword,
    fromDate,
    toDate,
  };
}

/** Builds the upstream query string from validated params (only known keys). */
export function toUpstreamSearchParams(params: InvoiceListParams): URLSearchParams {
  const search = new URLSearchParams({
    pageNum: String(params.pageNum),
    pageSize: String(params.pageSize),
    sortBy: params.sortBy,
    ordering: params.ordering,
  });
  if (params.status) search.set("status", params.status);
  if (params.keyword) search.set("keyword", params.keyword);
  if (params.fromDate) search.set("fromDate", params.fromDate);
  if (params.toDate) search.set("toDate", params.toDate);
  return search;
}

/** Builds a shallow record for browser URL state (omits values equal to defaults). */
export function toBrowserQuery(params: InvoiceListParams): Record<string, string> {
  const query: Record<string, string> = {};
  if (params.pageNum !== INVOICE_LIST_DEFAULTS.PAGE_NUMBER) query.pageNum = String(params.pageNum);
  if (params.pageSize !== INVOICE_LIST_DEFAULTS.PAGE_SIZE) query.pageSize = String(params.pageSize);
  if (params.sortBy !== INVOICE_LIST_DEFAULTS.SORT_BY) query.sortBy = params.sortBy;
  if (params.ordering !== INVOICE_LIST_DEFAULTS.ORDERING) query.ordering = params.ordering;
  if (params.status) query.status = params.status;
  if (params.keyword) query.keyword = params.keyword;
  if (params.fromDate) query.fromDate = params.fromDate;
  if (params.toDate) query.toDate = params.toDate;
  return query;
}
