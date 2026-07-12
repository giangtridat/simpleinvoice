/**
 * SINGLE SOURCE OF TRUTH for the create-invoice fields.
 *
 * Order, label, and required-ness live here ONCE. The form field type, the
 * server-side required list, the focus order, and the per-field validation
 * labels are all DERIVED from this array — so a new field cannot drift out of
 * sync across those places (the exact trap of lessons-learned L16). Order is the
 * focus order used when jumping to the first invalid field.
 */
export const CREATE_INVOICE_FIELDS = [
  { field: "currency", label: "Currency", required: true },
  { field: "invoiceDate", label: "Invoice date", required: true },
  { field: "dueDate", label: "Due date", required: true },
  { field: "description", label: "Invoice description", required: true },
  { field: "customerFirstName", label: "First name", required: true },
  { field: "customerLastName", label: "Last name", required: true },
  { field: "customerEmail", label: "Email", required: true },
  { field: "customerMobileNumber", label: "Mobile number", required: true },
  // Order MUST match the DOM/visual order in each section so the focus-first-invalid
  // jump lands on the topmost invalid field (see customer-billing/bank sections).
  { field: "billingPremise", label: "Premise / street", required: true },
  { field: "billingCity", label: "City", required: true },
  { field: "billingCounty", label: "State / county", required: true },
  { field: "billingCountryCode", label: "Country code", required: true },
  { field: "billingPostcode", label: "Postcode", required: true },
  { field: "bankAccountName", label: "Account name", required: true },
  { field: "bankAccountNumber", label: "Account number", required: true },
  { field: "bankSortCode", label: "Sort code", required: true },
  { field: "bankId", label: "Bank ID", required: false },
  { field: "itemName", label: "Item name", required: true },
  { field: "itemDescription", label: "Item description", required: true },
  { field: "itemQuantity", label: "Quantity", required: true },
  { field: "itemRate", label: "Rate", required: true },
  { field: "itemUOM", label: "Unit", required: true },
] as const;

/** Union of every create-invoice field name, derived from the registry. */
export type CreateInvoiceField = (typeof CREATE_INVOICE_FIELDS)[number]["field"];

/** Focus/iteration order — used to jump to the first invalid field on submit. */
export const CREATE_INVOICE_FIELD_ORDER: CreateInvoiceField[] = CREATE_INVOICE_FIELDS.map(
  (entry) => entry.field,
);

/** The fields the server requires to be non-empty. */
export const CREATE_INVOICE_REQUIRED_FIELDS: CreateInvoiceField[] = CREATE_INVOICE_FIELDS.filter(
  (entry) => entry.required,
).map((entry) => entry.field);

/** Human label per field, so errors read "First name is required.", etc. */
export const CREATE_INVOICE_FIELD_LABELS: Record<CreateInvoiceField, string> = Object.fromEntries(
  CREATE_INVOICE_FIELDS.map((entry) => [entry.field, entry.label]),
) as Record<CreateInvoiceField, string>;
