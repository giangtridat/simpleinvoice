"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { BFF_API_ROUTES } from "@/constants/app-constants";
import { bffApiClient } from "@/libs/api-handler";
import { SUPPRESS_ERROR_TOAST } from "@/libs/query-meta";
import type { InvoiceListParams, InvoiceListResult } from "@/shared/invoice";

/** Query-key factory — stable keys so pagination/filter changes cache correctly. */
export const invoiceKeys = {
  all: ["invoices"] as const,
  list: (params: InvoiceListParams) => [...invoiceKeys.all, "list", params] as const,
};

interface InvoiceListQueryOptions {
  /** Prevents a request while the caller is normalizing initial URL state. */
  enabled?: boolean;
}

function toRequestParams(params: InvoiceListParams): Record<string, string | number> {
  const request: Record<string, string | number> = {
    pageNum: params.pageNum,
    pageSize: params.pageSize,
    sortBy: params.sortBy,
    ordering: params.ordering,
  };
  if (params.status) request.status = params.status;
  if (params.keyword) request.keyword = params.keyword;
  if (params.fromDate) request.fromDate = params.fromDate;
  if (params.toDate) request.toDate = params.toDate;
  return request;
}

/** Fetches the invoice list from the BFF (which re-validates every param). */
export async function fetchInvoiceList(params: InvoiceListParams): Promise<InvoiceListResult> {
  const { data } = await bffApiClient.get<InvoiceListResult>(BFF_API_ROUTES.INVOICES, {
    params: toRequestParams(params),
  });
  return data;
}

/** react-query hook — keeps the previous page visible while the next one loads. */
export function useInvoiceListQuery(
  params: InvoiceListParams,
  { enabled = true }: InvoiceListQueryOptions = {},
) {
  return useQuery({
    queryKey: invoiceKeys.list(params),
    queryFn: () => fetchInvoiceList(params),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    enabled,
    // The list shows its own inline "Alert + Retry" → skip the global error toast.
    meta: SUPPRESS_ERROR_TOAST,
  });
}
