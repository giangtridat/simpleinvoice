"use client";

import { useMutation } from "@tanstack/react-query";

import { BFF_API_ROUTES } from "@/constants/app-constants";
import { bffApiClient } from "@/libs/api-handler";
import { SUPPRESS_ERROR_TOAST } from "@/libs/query-meta";
import type { CreateInvoiceInput, CreateInvoiceResult } from "@/shared/invoice";

export async function createInvoiceRequest(
  input: CreateInvoiceInput,
): Promise<CreateInvoiceResult> {
  const { data } = await bffApiClient.post<CreateInvoiceResult>(BFF_API_ROUTES.INVOICES, input);
  return data;
}

export function useCreateInvoiceMutation() {
  return useMutation<CreateInvoiceResult, unknown, CreateInvoiceInput>({
    mutationFn: createInvoiceRequest,
    meta: SUPPRESS_ERROR_TOAST,
  });
}
