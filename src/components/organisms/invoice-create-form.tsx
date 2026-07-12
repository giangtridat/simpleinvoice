"use client";

import { useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { Alert } from "@/components/atoms/alert";
import { Button } from "@/components/atoms/button";
import { APP_ROUTES, INVOICE_CURRENCIES, INVOICE_ITEM_UOMS } from "@/constants/app-constants";
import {
  CREATE_INVOICE_FIELD_ORDER,
  type CreateInvoiceField,
} from "@/constants/invoice-field-constants";
import { SUCCESS_MESSAGES, VALIDATION_MESSAGES } from "@/constants/message-constants";
import {
  normalizeCreateInvoiceInput,
  validateCreateInvoiceInput,
} from "@/helpers/invoice-create";
import { hasNoErrors, type FieldErrors } from "@/helpers/validation";
import { notifySuccess } from "@/hooks/use-toast-store";
import { parseBffError } from "@/libs/api-handler";
import { useCreateInvoiceMutation } from "@/page-actions/invoice-create-actions";
import { invoiceKeys } from "@/page-actions/invoice-list-actions";
import type { CreateInvoiceInput } from "@/shared/invoice";

import { BankAccountSection } from "./invoice-create/bank-account-section";
import { CustomerBillingSection } from "./invoice-create/customer-billing-section";
import { InvoiceDetailsSection } from "./invoice-create/invoice-details-section";
import { LineItemSection } from "./invoice-create/line-item-section";

function initialValues(): CreateInvoiceInput {
  const blanks = Object.fromEntries(
    CREATE_INVOICE_FIELD_ORDER.map((field) => [field, ""]),
  ) as CreateInvoiceInput;
  return {
    ...blanks,
    currency: INVOICE_CURRENCIES[0],
    invoiceDate: dayjs().format("YYYY-MM-DD"),
    dueDate: dayjs().add(30, "day").format("YYYY-MM-DD"),
    itemQuantity: "1",
    itemUOM: INVOICE_ITEM_UOMS[0],
  };
}

/**
 * Surface a blocked submit: scroll the window to the top so the error Alert is in
 * view, then move focus to the first invalid field for keyboard/screen-reader
 * users. `preventScroll` keeps the focus call from fighting the scroll-to-top.
 */
function revealErrors(errors: FieldErrors<CreateInvoiceField>): void {
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const firstField = CREATE_INVOICE_FIELD_ORDER.find((field) => errors[field]);
  if (firstField) document.getElementById(firstField)?.focus({ preventScroll: true });
}

/**
 * Orchestrates the Create-Invoice form: owns the field state, validation and
 * submit flow, and composes the four presentational sections. Each section is a
 * controlled slice that reads `values`/`fieldErrors` and reports edits via
 * `updateField`.
 */
export function InvoiceCreateForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const mutation = useCreateInvoiceMutation();
  const [values, setValues] = useState<CreateInvoiceInput>(initialValues);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<CreateInvoiceField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  // Synchronous in-flight latch: React state/`isPending` lag a render, so two
  // submits dispatched in the same tick could both pass a state-based guard.
  const isSubmittingRef = useRef(false);

  function updateField(field: CreateInvoiceField, value: string): void {
    setValues((current) => ({ ...current, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmittingRef.current || mutation.isPending || isNavigating) return;
    setFormError(null);
    // Trim/normalize BEFORE validating and sending, so a value like "Archie  "
    // is submitted as "Archie". Reflect it in the fields too. The server re-runs
    // the same normalize (defense in depth).
    const cleaned = normalizeCreateInvoiceInput(values);
    setValues(cleaned);
    const errors = validateCreateInvoiceInput(cleaned);
    setFieldErrors(errors);
    if (!hasNoErrors(errors)) {
      setFormError(VALIDATION_MESSAGES.FORM_HAS_ERRORS);
      revealErrors(errors);
      return;
    }

    isSubmittingRef.current = true;
    try {
      await mutation.mutateAsync(cleaned);
    } catch (error) {
      isSubmittingRef.current = false;
      const parsed = parseBffError(error);
      const serverErrors = (parsed.fields ?? {}) as FieldErrors<CreateInvoiceField>;
      if (parsed.fields) setFieldErrors(serverErrors);
      setFormError(parsed.message);
      revealErrors(serverErrors);
      return;
    }

    // Created. Confirm + navigate FIRST; refresh the list in the background so a
    // failed refetch can never turn a real create into an error banner.
    setIsNavigating(true);
    notifySuccess(SUCCESS_MESSAGES.INVOICE_CREATED);
    // Fire-and-forget: a failed background refetch must never turn a confirmed
    // create into an error, so swallow it (the list refetches on mount anyway).
    queryClient.invalidateQueries({ queryKey: invoiceKeys.all }).catch(() => {});
    router.push(APP_ROUTES.INVOICE_LIST);
  }

  const isSubmitting = mutation.isPending || isNavigating;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert>{formError}</Alert> : null}

      <InvoiceDetailsSection values={values} errors={fieldErrors} onFieldChange={updateField} />
      <CustomerBillingSection values={values} errors={fieldErrors} onFieldChange={updateField} />
      <BankAccountSection values={values} errors={fieldErrors} onFieldChange={updateField} />
      <LineItemSection values={values} errors={fieldErrors} onFieldChange={updateField} />

      <div className="sticky bottom-4 z-20 flex flex-col-reverse gap-3 rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="secondary"
          disabled={isSubmitting}
          onClick={() => router.push(APP_ROUTES.INVOICE_LIST)}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting} loadingText="Creating invoice…">
          Create invoice
        </Button>
      </div>
    </form>
  );
}
