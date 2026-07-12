import { describe, expect, it } from "vitest";

import { INVOICE_CREATE_LIMITS } from "@/constants/app-constants";
import type { CreateInvoiceInput } from "@/shared/invoice";

import {
  buildCreateInvoicePayload,
  formatAccountNumberInput,
  formatSortCodeInput,
  generateInvoiceIdentifiers,
  normalizeCreateInvoiceInput,
  validateCreateInvoiceInput,
} from "./invoice-create";

export const validCreateInvoiceInput: CreateInvoiceInput = {
  currency: "GBP",
  invoiceDate: "2026-07-12",
  dueDate: "2026-08-11",
  description: "Consulting services",
  customerFirstName: "Jane",
  customerLastName: "Doe",
  customerEmail: "jane@example.com",
  customerMobileNumber: "+6591234567",
  billingPremise: "10 High Street",
  billingCountryCode: "GB",
  billingPostcode: "SW1A 1AA",
  billingCounty: "London",
  billingCity: "London",
  bankId: "",
  bankSortCode: "09-01-01",
  bankAccountNumber: "12345678",
  bankAccountName: "Simple Invoice Ltd",
  itemName: "Consulting",
  itemDescription: "One consulting engagement",
  itemQuantity: "2",
  itemRate: "100.25",
  itemUOM: "HOUR",
};

describe("create-invoice validation", () => {
  it("accepts a complete valid invoice and normalizes server input", () => {
    expect(validateCreateInvoiceInput(validCreateInvoiceInput)).toEqual({});
    expect(
      normalizeCreateInvoiceInput({
        ...validCreateInvoiceInput,
        billingCountryCode: "gb",
        itemQuantity: 2,
      }),
    ).toMatchObject({ billingCountryCode: "GB", itemQuantity: "2" });
  });

  it("rejects empty, malformed and out-of-bounds values", () => {
    const errors = validateCreateInvoiceInput({
      ...validCreateInvoiceInput,
      customerFirstName: "",
      customerEmail: "not-an-email",
      customerMobileNumber: "09123",
      invoiceDate: "2026-02-30",
      dueDate: "2026-01-01",
      itemQuantity: 0,
      itemRate: 1_000_000_001,
      currency: "BTC",
      itemUOM: "BOX",
    });
    expect(errors).toMatchObject({
      customerFirstName: expect.any(String),
      customerEmail: expect.any(String),
      customerMobileNumber: expect.any(String),
      invoiceDate: expect.any(String),
      itemQuantity: expect.any(String),
      itemRate: expect.any(String),
      currency: expect.any(String),
      itemUOM: expect.any(String),
    });
  });

  it("rejects hex/exponential/over-precise amounts before Number() coerces them", () => {
    expect(validateCreateInvoiceInput({ ...validCreateInvoiceInput, itemRate: "0x10" }).itemRate).toMatch(
      /valid amount/i,
    );
    expect(
      validateCreateInvoiceInput({ ...validCreateInvoiceInput, itemQuantity: "1e3" }).itemQuantity,
    ).toMatch(/valid quantity/i);
    // Money is capped at 2 decimal places.
    expect(
      validateCreateInvoiceInput({ ...validCreateInvoiceInput, itemRate: "1.999" }).itemRate,
    ).toMatch(/valid amount/i);
    // A plain decimal within precision is accepted.
    expect(
      validateCreateInvoiceInput({ ...validCreateInvoiceInput, itemRate: "100.25" }).itemRate,
    ).toBeUndefined();
  });

  it("rejects over-length fields and a malformed country code", () => {
    const errors = validateCreateInvoiceInput({
      ...validCreateInvoiceInput,
      description: "x".repeat(501), // > DESCRIPTION (500)
      customerEmail: `${"a".repeat(250)}@example.com`, // > EMAIL (254)
      billingCountryCode: "GBR", // 3 letters → not a 2-letter ISO code
    });
    expect(errors.description).toMatch(/too long/i);
    expect(errors.customerEmail).toMatch(/valid email/i);
    expect(errors.billingCountryCode).toMatch(/country code/i);
  });

  it("rejects a valid due date before the invoice date", () => {
    expect(
      validateCreateInvoiceInput({
        ...validCreateInvoiceInput,
        invoiceDate: "2026-07-12",
        dueDate: "2026-07-11",
      }).dueDate,
    ).toMatch(/cannot be before/i);
  });

  it("rejects a malformed sort code and a non-digit account number", () => {
    const errors = validateCreateInvoiceInput({
      ...validCreateInvoiceInput,
      bankSortCode: "0901011", // missing hyphens / wrong length
      bankAccountNumber: "12ab5678", // contains letters
    });
    expect(errors.bankSortCode).toMatch(/sort code/i);
    expect(errors.bankAccountNumber).toMatch(/digits/i);
  });

  it("accepts a well-formed sort code and account number", () => {
    const errors = validateCreateInvoiceInput({
      ...validCreateInvoiceInput,
      bankSortCode: "09-01-01",
      bankAccountNumber: "12345678",
    });
    expect(errors.bankSortCode).toBeUndefined();
    expect(errors.bankAccountNumber).toBeUndefined();
  });
});

describe("bank field input formatters", () => {
  it("auto-groups sort-code digits as NN-NN-NN, drops non-digits, caps at 6 digits", () => {
    expect(formatSortCodeInput("090101")).toBe("09-01-01");
    expect(formatSortCodeInput("09")).toBe("09");
    expect(formatSortCodeInput("0901")).toBe("09-01");
    expect(formatSortCodeInput("12x34y56z78")).toBe("12-34-56");
    expect(formatSortCodeInput("09010199")).toBe("09-01-01"); // 7th/8th digit ignored
    expect(formatSortCodeInput("09-01-01")).toBe("09-01-01"); // already-grouped is stable
    expect(formatSortCodeInput("")).toBe("");
  });

  it("keeps only digits (max 18) in an account number", () => {
    expect(formatAccountNumberInput("12ab5678")).toBe("125678");
    expect(formatAccountNumberInput("6475-8993-4")).toBe("647589934");
    expect(formatAccountNumberInput("1".repeat(25))).toBe("1".repeat(18));
  });
});

describe("create-invoice payload", () => {
  it("generates collision-resistant identifiers with a compact entropy suffix", () => {
    // 12 hex of the uuid (dashes stripped) — enough entropy, but short enough to
    // stay under the upstream 50-char identifier cap.
    expect(generateInvoiceIdentifiers(123, "550e8400-e29b-41d4-a716-446655440000")).toEqual({
      invoiceNumber: "INV-123-550e8400e29b",
      invoiceReference: "#123-550e8400e29b",
    });
  });

  it("keeps both identifiers within the upstream length cap (a longer value 500s upstream)", () => {
    // Regression guard for the 54-char `INV-<ts>-<uuid>` bug: a >50-char
    // invoiceNumber/reference surfaces upstream as a misleading DB-error 500.
    const { invoiceNumber, invoiceReference } = generateInvoiceIdentifiers();
    expect(invoiceNumber.length).toBeLessThanOrEqual(INVOICE_CREATE_LIMITS.IDENTIFIER);
    expect(invoiceReference.length).toBeLessThanOrEqual(INVOICE_CREATE_LIMITS.IDENTIFIER);
  });

  it("builds the documented one-invoice, one-item upstream envelope", () => {
    const payload = buildCreateInvoicePayload(validCreateInvoiceInput, {
      invoiceNumber: "INV-1",
      invoiceReference: "#1",
    });
    expect(payload.invoices).toHaveLength(1);
    expect(payload.invoices[0].items).toHaveLength(1);
    expect(payload.invoices[0]).toMatchObject({
      invoiceNumber: "INV-1",
      invoiceReference: "#1",
      currency: "GBP",
      customer: {
        contact: { email: "jane@example.com", mobileNumber: "+6591234567" },
        addresses: [{ addressType: "BILLING", countryCode: "GB" }],
      },
      items: [{ itemName: "Consulting", quantity: 2, rate: 100.25, itemUOM: "HOUR" }],
      documents: [],
      customFields: [],
      extensions: [],
    });
  });
});
