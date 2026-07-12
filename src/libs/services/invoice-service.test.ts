import { beforeEach, describe, expect, it, vi } from "vitest";

import type { InvoiceListParams } from "@/shared/invoice";

const { upstreamApiClient, getApiBaseUrl, buildUpstreamAuthHeaders } = vi.hoisted(() => ({
  upstreamApiClient: { get: vi.fn(), post: vi.fn() },
  getApiBaseUrl: vi.fn(() => "https://api.example"),
  buildUpstreamAuthHeaders: vi.fn(() => ({ Authorization: "Bearer x", "org-token": "y" })), // ALLOW_FAKE_SECRET
}));
vi.mock("../upstream-client", () => ({
  upstreamApiClient,
  getApiBaseUrl,
  buildUpstreamAuthHeaders,
}));

import { createInvoice, fetchInvoices, normalizeInvoiceList } from "./invoice-service";

const validCreateInvoiceInput = {
  currency: "GBP",
  invoiceDate: "2026-07-12",
  dueDate: "2026-08-11",
  description: "Services",
  customerFirstName: "Jane",
  customerLastName: "Doe",
  customerEmail: "jane@example.com",
  customerMobileNumber: "+6591234567",
  billingPremise: "10 High Street",
  billingCountryCode: "GB",
  billingPostcode: "SW1A",
  billingCounty: "London",
  billingCity: "London",
  bankId: "",
  bankSortCode: "09-01-01",
  bankAccountNumber: "12345678",
  bankAccountName: "Simple Invoice Ltd",
  itemName: "Consulting",
  itemDescription: "Consulting",
  itemQuantity: "2",
  itemRate: "100.25",
  itemUOM: "HOUR",
};

const params: InvoiceListParams = {
  pageNum: 2,
  pageSize: 10,
  sortBy: "INVOICE_DATE",
  ordering: "DESCENDING",
};

const session = {
  accessToken: "at", // ALLOW_FAKE_SECRET
  userId: "u-1",
  refreshToken: "rt", // ALLOW_FAKE_SECRET
  orgToken: "ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userName: "U",
  expiresAt: 0,
};

describe("normalizeInvoiceList", () => {
  it("reads a `{ data: { invoices, paging } }` envelope and maps fields", () => {
    const result = normalizeInvoiceList(
      {
        data: {
          invoices: [
            {
              invoiceNumber: "INV1",
              customer: { firstName: "Jane", lastName: "Doe" },
              currency: "GBP",
              totalAmount: 1000,
              status: "Paid",
              invoiceDate: "2021-05-27",
              dueDate: "2021-06-04",
            },
          ],
          paging: { pageNum: 2, pageSize: 10, total: 42 },
        },
      },
      params,
    );
    expect(result.invoices).toHaveLength(1);
    expect(result.invoices[0]).toMatchObject({
      invoiceNumber: "INV1",
      customerName: "Jane Doe",
      currency: "GBP",
      totalAmount: 1000,
      status: "Paid",
    });
    expect(result.paging).toEqual({ pageNum: 2, pageSize: 10, total: 42 });
  });

  it("maps the upstream status ARRAY to the active key, and reads pageNumber/totalRecords", () => {
    const result = normalizeInvoiceList(
      {
        data: [
          {
            invoiceNumber: "A",
            status: [
              { key: "Paid", value: false },
              { key: "Due", value: true },
            ],
          },
        ],
        paging: { pageNumber: 2, pageSize: 10, totalRecords: 271 },
      },
      params,
    );
    expect(result.invoices[0].status).toBe("Due");
    expect(result.paging).toEqual({ pageNum: 2, pageSize: 10, total: 271 });
  });

  it("reads the single-level `{ data: [ … ], paging }` envelope (the PaginatedResponse shape)", () => {
    const result = normalizeInvoiceList(
      {
        data: [{ invoiceNumber: "A" }, { invoiceNumber: "B" }],
        paging: { pageNum: 3, pageSize: 10, total: 25 },
      },
      params,
    );
    expect(result.invoices.map((i) => i.invoiceNumber)).toEqual(["A", "B"]);
    expect(result.paging).toEqual({ pageNum: 3, pageSize: 10, total: 25 });
  });

  it("handles a flat array response", () => {
    const result = normalizeInvoiceList([{ invoiceNumber: "A" }, { invoiceNumber: "B" }], params);
    expect(result.invoices.map((i) => i.invoiceNumber)).toEqual(["A", "B"]);
    expect(result.paging.total).toBe(2);
  });

  it("is defensive against missing/garbage fields", () => {
    const result = normalizeInvoiceList({ data: { invoices: [{}, null, "nope"] } }, params);
    expect(result.invoices).toHaveLength(3);
    expect(result.invoices[0]).toMatchObject({
      invoiceNumber: "",
      customerName: "",
      totalAmount: 0,
    });
    // paging falls back to params/count when absent
    expect(result.paging).toEqual({ pageNum: 2, pageSize: 10, total: 3 });
  });

  it("returns an empty list for an unexpected shape", () => {
    expect(normalizeInvoiceList(null, params).invoices).toEqual([]);
    expect(normalizeInvoiceList({ weird: true }, params).invoices).toEqual([]);
  });
});

describe("fetchInvoices", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls the invoice-service with auth headers and returns normalized data", async () => {
    upstreamApiClient.get.mockResolvedValue({
      data: { data: { invoices: [{ invoiceNumber: "X" }] } },
    });

    const result = await fetchInvoices(session, params);

    expect(result.invoices[0].invoiceNumber).toBe("X");
    const [url, config] = upstreamApiClient.get.mock.calls[0];
    expect(url).toContain("https://api.example/invoice-service/1.0.0/invoices?");
    expect(url).toContain("pageNum=2");
    expect(config.headers).toHaveProperty("org-token");
    expect(buildUpstreamAuthHeaders).toHaveBeenCalledWith(session);
  });
});

describe("createInvoice", () => {
  beforeEach(() => vi.clearAllMocks());

  it("posts one item with server identifiers, auth, and synchronous operation mode", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: {} });
    const result = await createInvoice(session, validCreateInvoiceInput);

    expect(result.invoiceNumber).toMatch(/^INV-\d+-[0-9a-f]{12}$/);
    const [url, payload, config] = upstreamApiClient.post.mock.calls[0];
    expect(url).toBe("https://api.example/invoice-service/1.0.0/invoices");
    expect(payload.invoices).toHaveLength(1);
    expect(payload.invoices[0].items).toHaveLength(1);
    expect(payload.invoices[0].invoiceNumber).toBe(result.invoiceNumber);
    expect(config.headers).toMatchObject({
      "Operation-Mode": "SYNC",
      "Content-Type": "application/json",
      "org-token": "y",
    });
    expect(buildUpstreamAuthHeaders).toHaveBeenCalledWith(session);
  });
});
