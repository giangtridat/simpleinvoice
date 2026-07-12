import { FormField } from "@/components/molecules/form-field";
import { INVOICE_CREATE_LIMITS } from "@/constants/app-constants";

import { FormSection, type InvoiceFormSectionProps } from "./form-section";

/** Customer identity and the billing address the invoice is issued to. */
export function CustomerBillingSection({ values, errors, onFieldChange }: InvoiceFormSectionProps) {
  return (
    <FormSection
      title="Customer & billing address"
      description="Who will receive this invoice and where they are billed."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="customerFirstName"
          label="First name"
          required
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.customerFirstName}
          error={errors.customerFirstName}
          onChange={(event) => onFieldChange("customerFirstName", event.target.value)}
        />
        <FormField
          id="customerLastName"
          label="Last name"
          required
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.customerLastName}
          error={errors.customerLastName}
          onChange={(event) => onFieldChange("customerLastName", event.target.value)}
        />
        <FormField
          id="customerEmail"
          label="Email"
          type="email"
          autoComplete="email"
          required
          maxLength={INVOICE_CREATE_LIMITS.EMAIL}
          value={values.customerEmail}
          error={errors.customerEmail}
          onChange={(event) => onFieldChange("customerEmail", event.target.value)}
        />
        <FormField
          id="customerMobileNumber"
          label="Mobile number"
          type="tel"
          autoComplete="tel"
          required
          maxLength={INVOICE_CREATE_LIMITS.MOBILE}
          placeholder="+6591234567"
          value={values.customerMobileNumber}
          error={errors.customerMobileNumber}
          onChange={(event) => onFieldChange("customerMobileNumber", event.target.value)}
        />
        <FormField
          id="billingPremise"
          label="Premise / street"
          autoComplete="street-address"
          required
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.billingPremise}
          error={errors.billingPremise}
          onChange={(event) => onFieldChange("billingPremise", event.target.value)}
        />
        <FormField
          id="billingCity"
          label="City"
          autoComplete="address-level2"
          required
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.billingCity}
          error={errors.billingCity}
          onChange={(event) => onFieldChange("billingCity", event.target.value)}
        />
        <FormField
          id="billingCounty"
          label="State / county"
          autoComplete="address-level1"
          required
          maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
          value={values.billingCounty}
          error={errors.billingCounty}
          onChange={(event) => onFieldChange("billingCounty", event.target.value)}
        />
        <div className="grid grid-cols-[1fr_1.5fr] gap-4">
          <FormField
            id="billingCountryCode"
            label="Country code"
            autoComplete="country"
            required
            maxLength={INVOICE_CREATE_LIMITS.COUNTRY_CODE}
            placeholder="GB"
            value={values.billingCountryCode}
            error={errors.billingCountryCode}
            onChange={(event) => onFieldChange("billingCountryCode", event.target.value.toUpperCase())}
          />
          <FormField
            id="billingPostcode"
            label="Postcode"
            autoComplete="postal-code"
            required
            maxLength={INVOICE_CREATE_LIMITS.SHORT_TEXT}
            value={values.billingPostcode}
            error={errors.billingPostcode}
            onChange={(event) => onFieldChange("billingPostcode", event.target.value)}
          />
        </div>
      </div>
    </FormSection>
  );
}
