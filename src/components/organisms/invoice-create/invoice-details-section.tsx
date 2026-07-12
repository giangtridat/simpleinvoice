import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import { INVOICE_CREATE_LIMITS, INVOICE_CURRENCY_OPTIONS } from "@/constants/app-constants";

import { FormSection, type InvoiceFormSectionProps } from "./form-section";

/** Billing dates, currency and purpose of the invoice. */
export function InvoiceDetailsSection({ values, errors, onFieldChange }: InvoiceFormSectionProps) {
  return (
    <FormSection title="Invoice details" description="Set the billing dates, currency and purpose.">
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          id="currency"
          label="Currency"
          options={INVOICE_CURRENCY_OPTIONS}
          required
          value={values.currency}
          error={errors.currency}
          onChange={(event) => onFieldChange("currency", event.target.value)}
        />
        <FormField
          id="invoiceDate"
          label="Invoice date"
          type="date"
          required
          value={values.invoiceDate}
          error={errors.invoiceDate}
          onChange={(event) => onFieldChange("invoiceDate", event.target.value)}
        />
        <FormField
          id="dueDate"
          label="Due date"
          type="date"
          required
          min={values.invoiceDate}
          value={values.dueDate}
          error={errors.dueDate}
          onChange={(event) => onFieldChange("dueDate", event.target.value)}
        />
        <div className="sm:col-span-3">
          <TextareaField
            id="description"
            label="Invoice description"
            required
            maxLength={INVOICE_CREATE_LIMITS.DESCRIPTION}
            value={values.description}
            error={errors.description}
            onChange={(event) => onFieldChange("description", event.target.value)}
          />
        </div>
      </div>
    </FormSection>
  );
}
