/**
 * SERVER-ONLY invoice-service client. Fetches the invoice list from 101 Digital
 * and normalizes the (loosely-documented) upstream response into our `Invoice`
 * contract defensively, so the UI never depends on the raw upstream shape.
 */
import "server-only";

import {
  UPSTREAM_ENDPOINTS,
  UPSTREAM_OPERATION_MODE_HEADER,
  UPSTREAM_OPERATION_MODE_SYNC,
} from "@/constants/api-constants";
import { INVOICE_STATUSES, type InvoiceStatus } from "@/constants/app-constants";
import { toUpstreamSearchParams } from "@/helpers/invoice-query";
import { buildCreateInvoicePayload, generateInvoiceIdentifiers } from "@/helpers/invoice-create";
import type {
  CreateInvoiceInput,
  CreateInvoiceResult,
  Invoice,
  InvoiceListParams,
  InvoiceListResult,
} from "@/shared/invoice";
import type { SessionPayload } from "@/shared/type";

import { buildUpstreamAuthHeaders, getApiBaseUrl, upstreamApiClient } from "../upstream-client";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function asNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Upstream `status` is an ARRAY of `{ key, value:boolean }` (e.g.
 * `[{key:"Due", value:true}]`), NOT a string — the active status is the entry with
 * `value === true`. Tolerates a plain string too.
 */
function extractStatus(raw: unknown): InvoiceStatus | "" {
  const key = Array.isArray(raw)
    ? asString(asRecord(raw.find((entry) => asRecord(entry).value === true) ?? raw[0]).key)
    : asString(raw);
  // Only surface a status we recognise (same set the filter uses); anything else
  // → "" (renders as "—"), keeping `Invoice.status` a concrete union, not `string`.
  return (INVOICE_STATUSES as readonly string[]).includes(key) ? (key as InvoiceStatus) : "";
}

/** Maps one raw upstream invoice into the normalized `Invoice` row. */
function normalizeInvoice(raw: unknown): Invoice {
  const r = asRecord(raw);
  const customer = asRecord(r.customer);
  const customerName = `${asString(customer.firstName)} ${asString(customer.lastName)}`.trim();
  return {
    id: asString(r.invoiceId ?? r.id ?? r.invoiceNumber),
    invoiceNumber: asString(r.invoiceNumber),
    invoiceReference: asString(r.invoiceReference),
    customerName,
    currency: asString(r.currency),
    totalAmount: asNumber(r.totalAmount ?? r.total ?? r.amount),
    status: extractStatus(r.status),
    invoiceDate: asString(r.invoiceDate),
    dueDate: asString(r.dueDate),
  };
}

/**
 * Normalizes the (undocumented) list envelope. Tolerant of every plausible shape:
 * a flat array, `{data:[…],paging}` (the repo's own PaginatedResponse shape),
 * `{invoices:[…],paging}`, `{data:{invoices:[…],paging}}`, and `{data:{data:[…]}}`.
 * IMPORTANT: check `root.data` for an array BEFORE unwrapping it, or the
 * single-level `{data:[…]}` envelope silently normalizes to an empty list.
 */
export function normalizeInvoiceList(data: unknown, params: InvoiceListParams): InvoiceListResult {
  const root = asRecord(data);
  const nested = asRecord(root.data); // one level down; {} when root.data isn't an object
  const rawList = Array.isArray(data)
    ? data
    : Array.isArray(root.data)
      ? root.data
      : Array.isArray(root.invoices)
        ? root.invoices
        : Array.isArray(nested.invoices)
          ? nested.invoices
          : Array.isArray(nested.data)
            ? nested.data
            : [];
  const invoices = rawList.map(normalizeInvoice);
  // Paging may sit at the root or one level down under `data`.
  const paging = asRecord(
    root.paging ??
      root.summary ??
      root.paginationInfo ??
      nested.paging ??
      nested.summary ??
      nested.paginationInfo,
  );
  return {
    invoices,
    paging: {
      // Sandbox uses `pageNumber`/`totalRecords`; keep the other spellings for safety.
      pageNum: asNumber(paging.pageNum ?? paging.pageNumber ?? paging.page) || params.pageNum,
      pageSize: asNumber(paging.pageSize) || params.pageSize,
      total: asNumber(paging.total ?? paging.totalRecords ?? paging.totalCount) || invoices.length,
    },
  };
}

export async function fetchInvoices(
  session: SessionPayload,
  params: InvoiceListParams,
): Promise<InvoiceListResult> {
  const url = `${getApiBaseUrl()}${UPSTREAM_ENDPOINTS.INVOICES}?${toUpstreamSearchParams(params).toString()}`;
  const response = await upstreamApiClient.get(url, {
    headers: buildUpstreamAuthHeaders(session),
  });
  return normalizeInvoiceList(response.data, params);
}

/** Creates exactly one invoice and returns only non-sensitive identifiers. */
export async function createInvoice(
  session: SessionPayload,
  input: CreateInvoiceInput,
): Promise<CreateInvoiceResult> {
  const identifiers = generateInvoiceIdentifiers();
  const payload = buildCreateInvoicePayload(input, identifiers);
  const url = `${getApiBaseUrl()}${UPSTREAM_ENDPOINTS.INVOICES}`;
  await upstreamApiClient.post(url, payload, {
    headers: {
      ...buildUpstreamAuthHeaders(session),
      [UPSTREAM_OPERATION_MODE_HEADER]: UPSTREAM_OPERATION_MODE_SYNC,
      "Content-Type": "application/json",
    },
  });
  return identifiers;
}
