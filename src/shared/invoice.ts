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
import type { CreateInvoiceField } from "@/constants/invoice-field-constants";

/**
 * The flat form/BFF shape: one string per create-invoice field. Derived from the
 * field registry so it can never drift from the required-list / labels / focus
 * order (see `constants/invoice-field-constants.ts`).
 */
export type CreateInvoiceInput = Record<CreateInvoiceField, string>;

export interface CreateInvoiceResult {
  invoiceNumber: string;
  invoiceReference: string;
}

export interface UpstreamInvoicePayload {
  invoices: [
    {
      bankAccount: {
        bankId: string;
        sortCode: string;
        accountNumber: string;
        accountName: string;
      };
      customer: {
        firstName: string;
        lastName: string;
        contact: { email: string; mobileNumber: string };
        addresses: [
          {
            premise: string;
            countryCode: string;
            postcode: string;
            county: string;
            city: string;
            addressType: "BILLING";
          },
        ];
      };
      documents: [];
      invoiceReference: string;
      invoiceNumber: string;
      currency: string;
      invoiceDate: string;
      dueDate: string;
      description: string;
      customFields: [];
      extensions: [];
      items: [
        {
          itemReference: string;
          description: string;
          quantity: number;
          rate: number;
          itemName: string;
          itemUOM: string;
          customFields: [];
          extensions: [];
        },
      ];
    },
  ];
}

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
