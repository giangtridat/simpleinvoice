import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { TextareaField } from "@/components/molecules/textarea-field";
import { INVOICE_CREATE_LIMITS, INVOICE_ITEM_UOM_OPTIONS } from "@/constants/app-constants";

import { FormSection, type InvoiceFormSectionProps } from "./form-section";

/** The single line item this assessment supports, with a live line total. */
export function LineItemSection({ values, errors, onFieldChange }: InvoiceFormSectionProps) {
  const quantity = Number(values.itemQuantity);
  const rate = Number(values.itemRate);
  const lineTotal = Number.isFinite(quantity * rate) ? quantity * rate : 0;

  return (
    <FormSection
      title="Line item"
      description="This assessment supports exactly one item per invoice."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-4">
          <FormField
            id="itemName"
            label="Item name"
            required
            maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
            value={values.itemName}
            error={errors.itemName}
            onChange={(event) => onFieldChange("itemName", event.target.value)}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <TextareaField
            id="itemDescription"
            label="Item description"
            required
            maxLength={INVOICE_CREATE_LIMITS.DESCRIPTION}
            value={values.itemDescription}
            error={errors.itemDescription}
            onChange={(event) => onFieldChange("itemDescription", event.target.value)}
          />
        </div>
        <FormField
          id="itemQuantity"
          label="Quantity"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="any"
          required
          value={values.itemQuantity}
          error={errors.itemQuantity}
          onChange={(event) => onFieldChange("itemQuantity", event.target.value)}
        />
        <FormField
          id="itemRate"
          label="Rate"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="any"
          required
          value={values.itemRate}
          error={errors.itemRate}
          onChange={(event) => onFieldChange("itemRate", event.target.value)}
        />
        <SelectField
          id="itemUOM"
          label="Unit"
          options={INVOICE_ITEM_UOM_OPTIONS}
          required
          value={values.itemUOM}
          error={errors.itemUOM}
          onChange={(event) => onFieldChange("itemUOM", event.target.value)}
        />
        <div className="rounded-xl bg-zinc-50 p-3 text-right">
          <p className="text-xs font-medium text-zinc-500">Line total</p>
          <p className="mt-1 font-mono text-lg font-semibold text-zinc-950 tabular-nums">
            {values.currency}{" "}
            {lineTotal.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
      </div>
    </FormSection>
  );
}
