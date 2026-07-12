/**
 * Invoice feature types. Co-located with the feature (per the scalability
 * roadmap) rather than in the cross-cutting `shared/type.ts`.
 *
 * NOTE: the invoice-service list response shape is not fully documented; the
 * service layer (`libs/services/invoice-service.ts`) parses defensively into
 * this NORMALIZED shape, so the UI depends on this contract, not the raw upstream
 * JSON. Confirm/adjust the mapping against the real sandbox response.
 */
import type { InvoiceOrdering, InvoiceSortField, InvoiceStatus } from "@/constants/app-constants";

/** A normalized invoice row for the list view. */
export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceReference: string;
  customerName: string;
  currency: string;
  totalAmount: number;
  /** A recognised status, or "" when the invoice has none (renders as "—"). */
  status: InvoiceStatus | "";
  invoiceDate: string; // ISO date string
  dueDate: string; // ISO date string
}

/** Validated/whitelisted list query params (server + client share this shape). */
export interface InvoiceListParams {
  pageNum: number;
  pageSize: number;
  sortBy: InvoiceSortField;
  ordering: InvoiceOrdering;
  status?: InvoiceStatus;
  keyword?: string;
  /** Inclusive invoice-date range filter (YYYY-MM-DD). */
  fromDate?: string;
  toDate?: string;
}

/** Normalized paginated list result returned by the BFF to the browser. */
export interface InvoiceListResult {
  invoices: Invoice[];
  paging: {
    pageNum: number;
    pageSize: number;
    total: number;
  };
}
