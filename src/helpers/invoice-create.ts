import dayjs from "dayjs";

import {
  INVOICE_ADDRESS_TYPE_BILLING,
  INVOICE_CREATE_LIMITS,
  INVOICE_CURRENCIES,
  INVOICE_ITEM_UOMS,
} from "@/constants/app-constants";
import {
  requiredFieldMessage,
  textTooLongMessage,
  VALIDATION_MESSAGES,
} from "@/constants/message-constants";
import {
  ACCOUNT_NUMBER_PATTERN,
  E164_MOBILE_PATTERN,
  EMAIL_PATTERN,
  ISO_COUNTRY_CODE_PATTERN,
  ISO_DATE_PATTERN,
  MONEY_PATTERN,
  QUANTITY_PATTERN,
  SORT_CODE_PATTERN,
} from "@/constants/regex-constants";
import {
  CREATE_INVOICE_REQUIRED_FIELDS,
  type CreateInvoiceField,
} from "@/constants/invoice-field-constants";
import type { CreateInvoiceInput, UpstreamInvoicePayload } from "@/shared/invoice";

import type { FieldErrors } from "./validation";

export type { CreateInvoiceField };

function readString(record: Record<string, unknown>, key: CreateInvoiceField): string {
  const value = record[key];
  if (typeof value === "number" && (key === "itemQuantity" || key === "itemRate")) {
    return String(value);
  }
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeCreateInvoiceInput(input: unknown): CreateInvoiceInput {
  const record =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  return {
    currency: readString(record, "currency"),
    invoiceDate: readString(record, "invoiceDate"),
    dueDate: readString(record, "dueDate"),
    description: readString(record, "description"),
    customerFirstName: readString(record, "customerFirstName"),
    customerLastName: readString(record, "customerLastName"),
    customerEmail: readString(record, "customerEmail"),
    customerMobileNumber: readString(record, "customerMobileNumber"),
    billingPremise: readString(record, "billingPremise"),
    billingCountryCode: readString(record, "billingCountryCode").toUpperCase(),
    billingPostcode: readString(record, "billingPostcode"),
    billingCounty: readString(record, "billingCounty"),
    billingCity: readString(record, "billingCity"),
    bankId: readString(record, "bankId"),
    bankSortCode: readString(record, "bankSortCode"),
    bankAccountNumber: readString(record, "bankAccountNumber"),
    bankAccountName: readString(record, "bankAccountName"),
    itemName: readString(record, "itemName"),
    itemDescription: readString(record, "itemDescription"),
    itemQuantity: readString(record, "itemQuantity"),
    itemRate: readString(record, "itemRate"),
    itemUOM: readString(record, "itemUOM"),
  };
}

function isRealIsoDate(value: string): boolean {
  return (
    ISO_DATE_PATTERN.test(value) &&
    dayjs(value).isValid() &&
    dayjs(value).format("YYYY-MM-DD") === value
  );
}

export function validateCreateInvoiceInput(input: unknown): FieldErrors<CreateInvoiceField> {
  const values = normalizeCreateInvoiceInput(input);
  const errors: FieldErrors<CreateInvoiceField> = {};

  for (const field of CREATE_INVOICE_REQUIRED_FIELDS) {
    if (!values[field]) errors[field] = requiredFieldMessage(field);
  }

  if (values.currency && !(INVOICE_CURRENCIES as readonly string[]).includes(values.currency)) {
    errors.currency = VALIDATION_MESSAGES.CURRENCY_INVALID;
  }
  if (values.itemUOM && !(INVOICE_ITEM_UOMS as readonly string[]).includes(values.itemUOM)) {
    errors.itemUOM = VALIDATION_MESSAGES.UOM_INVALID;
  }
  if (values.invoiceDate && !isRealIsoDate(values.invoiceDate)) {
    errors.invoiceDate = VALIDATION_MESSAGES.DATE_INVALID;
  }
  if (values.dueDate && !isRealIsoDate(values.dueDate)) {
    errors.dueDate = VALIDATION_MESSAGES.DATE_INVALID;
  }
  if (
    !errors.invoiceDate &&
    !errors.dueDate &&
    dayjs(values.dueDate).isBefore(values.invoiceDate, "day")
  ) {
    errors.dueDate = VALIDATION_MESSAGES.DUE_BEFORE_INVOICE;
  }
  if (
    values.customerEmail &&
    (values.customerEmail.length > INVOICE_CREATE_LIMITS.EMAIL ||
      !EMAIL_PATTERN.test(values.customerEmail))
  ) {
    errors.customerEmail = VALIDATION_MESSAGES.EMAIL_INVALID;
  }
  if (
    values.customerMobileNumber &&
    (values.customerMobileNumber.length > INVOICE_CREATE_LIMITS.MOBILE ||
      !E164_MOBILE_PATTERN.test(values.customerMobileNumber))
  ) {
    errors.customerMobileNumber = VALIDATION_MESSAGES.MOBILE_INVALID;
  }
  if (values.billingCountryCode && !ISO_COUNTRY_CODE_PATTERN.test(values.billingCountryCode)) {
    errors.billingCountryCode = VALIDATION_MESSAGES.COUNTRY_CODE_INVALID;
  }
  if (values.bankSortCode && !SORT_CODE_PATTERN.test(values.bankSortCode)) {
    errors.bankSortCode = VALIDATION_MESSAGES.SORT_CODE_INVALID;
  }
  if (values.bankAccountNumber && !ACCOUNT_NUMBER_PATTERN.test(values.bankAccountNumber)) {
    errors.bankAccountNumber = VALIDATION_MESSAGES.ACCOUNT_NUMBER_INVALID;
  }

  const amountRules = {
    itemQuantity: {
      pattern: QUANTITY_PATTERN,
      invalid: VALIDATION_MESSAGES.QUANTITY_INVALID,
      positive: VALIDATION_MESSAGES.QUANTITY_POSITIVE,
      tooLarge: VALIDATION_MESSAGES.QUANTITY_TOO_LARGE,
      maximum: INVOICE_CREATE_LIMITS.QUANTITY,
    },
    itemRate: {
      pattern: MONEY_PATTERN,
      invalid: VALIDATION_MESSAGES.RATE_INVALID,
      positive: VALIDATION_MESSAGES.RATE_POSITIVE,
      tooLarge: VALIDATION_MESSAGES.RATE_TOO_LARGE,
      maximum: INVOICE_CREATE_LIMITS.RATE,
    },
  } as const;
  for (const field of ["itemQuantity", "itemRate"] as const) {
    if (!values[field]) continue;
    const rules = amountRules[field];
    // Reject hex/exponential/signed/over-precise BEFORE Number() coerces them.
    if (!rules.pattern.test(values[field])) {
      errors[field] = rules.invalid;
      continue;
    }
    const number = Number(values[field]);
    if (!Number.isFinite(number) || number <= 0) errors[field] = rules.positive;
    else if (number > rules.maximum) errors[field] = rules.tooLarge;
  }

  const longFields: CreateInvoiceField[] = ["description", "itemDescription"];
  for (const field of longFields) {
    if (values[field].length > INVOICE_CREATE_LIMITS.DESCRIPTION) {
      errors[field] = textTooLongMessage(field);
    }
  }
  for (const field of Object.keys(values) as CreateInvoiceField[]) {
    if (longFields.includes(field) || field === "customerEmail" || field === "customerMobileNumber")
      continue;
    if (values[field].length > INVOICE_CREATE_LIMITS.SHORT_TEXT) {
      errors[field] = textTooLongMessage(field);
    }
  }
  return errors;
}

/**
 * Groups a sort code as `NN-NN-NN` (max 6 digits, hyphen-separated) so it matches
 * `SORT_CODE_PATTERN`. Applied live on every keystroke — the field's onChange
 * restores the caret afterwards so the auto-inserted `-` doesn't jump it.
 */
export function formatSortCodeInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, INVOICE_CREATE_LIMITS.SORT_CODE_DIGITS);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6)].filter(Boolean).join("-");
}

/** Strips everything but digits from an account-number field (clamped to max). */
export function formatAccountNumberInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, INVOICE_CREATE_LIMITS.ACCOUNT_NUMBER_MAX);
}

export function generateInvoiceIdentifiers(
  now = Date.now(),
  uuid = crypto.randomUUID(),
): {
  invoiceNumber: string;
  invoiceReference: string;
} {
  // A ms timestamp + 12 hex of entropy is unique enough for this app while
  // keeping both identifiers ~30 chars — well under the upstream 50-char cap.
  // A full `${now}-${uuid}` suffix pushed invoiceNumber to 54 chars, which the
  // upstream rejects as a misleading 500 (see INVOICE_CREATE_LIMITS.IDENTIFIER).
  const shortEntropy = uuid.replace(/-/g, "").slice(0, 12);
  const uniqueSuffix = `${now}-${shortEntropy}`;
  // `.slice` is a hard guarantee the invariant holds even if the format changes.
  return {
    invoiceNumber: `INV-${uniqueSuffix}`.slice(0, INVOICE_CREATE_LIMITS.IDENTIFIER),
    invoiceReference: `#${uniqueSuffix}`.slice(0, INVOICE_CREATE_LIMITS.IDENTIFIER),
  };
}

export function buildCreateInvoicePayload(
  input: CreateInvoiceInput,
  identifiers: { invoiceNumber: string; invoiceReference: string },
): UpstreamInvoicePayload {
  const values = normalizeCreateInvoiceInput(input);
  return {
    invoices: [
      {
        bankAccount: {
          bankId: values.bankId,
          sortCode: values.bankSortCode,
          accountNumber: values.bankAccountNumber,
          accountName: values.bankAccountName,
        },
        customer: {
          firstName: values.customerFirstName,
          lastName: values.customerLastName,
          contact: { email: values.customerEmail, mobileNumber: values.customerMobileNumber },
          addresses: [
            {
              premise: values.billingPremise,
              countryCode: values.billingCountryCode,
              postcode: values.billingPostcode,
              county: values.billingCounty,
              city: values.billingCity,
              addressType: INVOICE_ADDRESS_TYPE_BILLING,
            },
          ],
        },
        documents: [],
        ...identifiers,
        currency: values.currency,
        invoiceDate: values.invoiceDate,
        dueDate: values.dueDate,
        description: values.description,
        customFields: [],
        extensions: [],
        items: [
          {
            // Capped like the identifiers themselves — an over-long reference risks
            // the same misleading upstream 500 (see INVOICE_CREATE_LIMITS.IDENTIFIER).
            itemReference: `item-${identifiers.invoiceNumber}`.slice(
              0,
              INVOICE_CREATE_LIMITS.IDENTIFIER,
            ),
            description: values.itemDescription,
            quantity: Number(values.itemQuantity),
            rate: Number(values.itemRate),
            itemName: values.itemName,
            itemUOM: values.itemUOM,
            customFields: [],
            extensions: [],
          },
        ],
      },
    ],
  };
}
