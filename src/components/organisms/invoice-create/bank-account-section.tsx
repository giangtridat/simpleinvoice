import type { ChangeEvent } from "react";

import { FormField } from "@/components/molecules/form-field";
import { INVOICE_CREATE_LIMITS } from "@/constants/app-constants";
import { formatAccountNumberInput, formatSortCodeInput } from "@/helpers/invoice-create";

import { FormSection, type InvoiceFormSectionProps } from "./form-section";

/** Index in `text` just after its `n`-th digit (for restoring a caret in a mask). */
function caretAfterDigits(text: string, n: number): number {
  if (n <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] >= "0" && text[index] <= "9") {
      seen += 1;
      if (seen === n) return index + 1;
    }
  }
  return text.length;
}

/** Payment destination shown on the invoice. Only the bank id is optional. */
export function BankAccountSection({ values, errors, onFieldChange }: InvoiceFormSectionProps) {
  // Auto-inserts the `-` separators as the user types (max 6 digits → NN-NN-NN),
  // while keeping the caret where the user was typing. Formatting every keystroke
  // otherwise snaps the caret to the end; we count digits before the caret and
  // restore it after the same digit in the grouped value (rAF = after React commits).
  function handleSortCodeChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.target;
    const caret = input.selectionStart ?? input.value.length;
    const digitsBeforeCaret = input.value.slice(0, caret).replace(/\D/g, "").length;
    const formatted = formatSortCodeInput(input.value);
    onFieldChange("bankSortCode", formatted);
    const nextCaret = caretAfterDigits(formatted, digitsBeforeCaret);
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(nextCaret, nextCaret);
    });
  }

  return (
    <FormSection title="Bank account" description="Payment destination shown for this invoice.">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="bankAccountName"
          label="Account name"
          autoComplete="name"
          required
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.bankAccountName}
          error={errors.bankAccountName}
          onChange={(event) => onFieldChange("bankAccountName", event.target.value)}
        />
        <FormField
          id="bankAccountNumber"
          label="Account number"
          inputMode="numeric"
          required
          placeholder="12345678"
          // No `maxLength`: the browser would count separators in a pasted value
          // (e.g. "1234-5678-…") and truncate real digits BEFORE onChange. The
          // formatter strips non-digits and clamps to the max after the fact.
          value={values.bankAccountNumber}
          error={errors.bankAccountNumber}
          onChange={(event) =>
            onFieldChange("bankAccountNumber", formatAccountNumberInput(event.target.value))
          }
        />
        <FormField
          id="bankSortCode"
          label="Sort code"
          inputMode="numeric"
          required
          placeholder="09-01-01"
          maxLength={INVOICE_CREATE_LIMITS.SORT_CODE_MAX}
          value={values.bankSortCode}
          error={errors.bankSortCode}
          onChange={handleSortCodeChange}
        />
        <FormField
          id="bankId"
          label="Bank ID (optional)"
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.bankId}
          error={errors.bankId}
          onChange={(event) => onFieldChange("bankId", event.target.value)}
        />
      </div>
    </FormSection>
  );
}
