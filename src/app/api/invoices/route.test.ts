// @vitest-environment node
import { AxiosError } from "axios";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, fetchInvoices, createInvoice, audit } = vi.hoisted(() => ({
  getSession: vi.fn(),
  fetchInvoices: vi.fn(),
  createInvoice: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("@/libs/session", () => ({ getSession }));
vi.mock("@/libs/services/invoice-service", () => ({ fetchInvoices, createInvoice }));
vi.mock("@/libs/logger", () => ({ logger: { audit, error: vi.fn() } }));
// Token renewal is unit-tested in upstream-request.test.ts; here we pass through
// so the route's own success/error mapping is what's exercised.
vi.mock("@/libs/upstream-request", () => ({
  callWithSession: (session: unknown, call: (s: unknown) => unknown) => call(session),
}));

import { INVOICE_CREATE_MAX_PER_KEY, invoiceCreateRateLimiter } from "@/libs/rate-limit";

import { GET, POST } from "./route";

const validSession = {
  accessToken: "at", // ALLOW_FAKE_SECRET
  orgToken: "ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userName: "U",
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
};

function get(query = ""): NextRequest {
  return new NextRequest(new URL(`http://localhost:3000/api/invoices${query}`));
}
function post(body: unknown, origin = "http://localhost:3000"): NextRequest {
  return new NextRequest("http://localhost:3000/api/invoices", {
    method: "POST",
    headers: { host: "localhost:3000", origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validCreateBody = {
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
function axiosError(status: number): AxiosError {
  const error = new AxiosError("upstream");
  error.response = { status } as never;
  return error;
}

describe("GET /api/invoices", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401s when there is no session (defense in depth)", async () => {
    getSession.mockResolvedValue(null);
    const res = await GET(get());
    expect(res.status).toBe(401);
    expect(fetchInvoices).not.toHaveBeenCalled();
  });

  it("returns the normalized list on success", async () => {
    getSession.mockResolvedValue(validSession);
    fetchInvoices.mockResolvedValue({
      invoices: [{ invoiceNumber: "INV1" }],
      paging: { pageNum: 1, pageSize: 10, total: 1 },
    });
    const res = await GET(get("?pageNum=1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ invoices: [{ invoiceNumber: "INV1" }] });
  });

  it("maps an upstream 401/403 to 401 (session expired), not a leak", async () => {
    getSession.mockResolvedValue(validSession);
    fetchInvoices.mockRejectedValue(axiosError(403));
    const res = await GET(get());
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("SESSION_EXPIRED");
  });

  it("collapses an upstream 5xx to 503", async () => {
    getSession.mockResolvedValue(validSession);
    fetchInvoices.mockRejectedValue(axiosError(502));
    const res = await GET(get());
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("UPSTREAM_UNAVAILABLE");
  });
});

describe("POST /api/invoices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invoiceCreateRateLimiter.resetAll();
  });

  it("rejects cross-origin requests before reading the session", async () => {
    const response = await POST(post(validCreateBody, "https://attacker.example"));
    expect(response.status).toBe(403);
    expect(getSession).not.toHaveBeenCalled();
    expect(createInvoice).not.toHaveBeenCalled();
  });

  it("requires a valid session before parsing or calling upstream", async () => {
    getSession.mockResolvedValue(null);
    const response = await POST(post(validCreateBody));
    expect(response.status).toBe(401);
    expect(createInvoice).not.toHaveBeenCalled();
  });

  it("returns safe per-field errors for invalid unknown JSON", async () => {
    getSession.mockResolvedValue(validSession);
    const response = await POST(post({ customerEmail: "bad", itemQuantity: -1 }));
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.fields).toMatchObject({
      currency: expect.any(String),
      customerEmail: expect.any(String),
    });
    expect(createInvoice).not.toHaveBeenCalled();
  });

  it("creates an invoice, returns only identifiers, and writes a non-PII audit event", async () => {
    getSession.mockResolvedValue({ ...validSession, userId: "user-1" });
    createInvoice.mockResolvedValue({ invoiceNumber: "INV-1", invoiceReference: "#1" });
    const response = await POST(post(validCreateBody));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ invoiceNumber: "INV-1", invoiceReference: "#1" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(createInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ organisationId: "org" }),
      expect.objectContaining({ customerEmail: "jane@example.com", itemQuantity: "2" }),
    );
    expect(audit).toHaveBeenCalledWith("INVOICE_CREATED", {
      userId: "user-1",
      organisationId: "org",
      invoiceNumber: "INV-1",
      invoiceReference: "#1",
    });
    expect(audit.mock.calls[0][1]).not.toHaveProperty("customerEmail");
  });

  it("maps upstream errors without leaking upstream text", async () => {
    getSession.mockResolvedValue(validSession);
    createInvoice.mockRejectedValue(axiosError(502));
    const response = await POST(post(validCreateBody));
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("upstream");
  });

  it("rate-limits a burst of creates from the same user with a 429 + Retry-After", async () => {
    getSession.mockResolvedValue({ ...validSession, userId: "burst-user" });
    createInvoice.mockResolvedValue({ invoiceNumber: "INV-1", invoiceReference: "#1" });
    for (let i = 0; i < INVOICE_CREATE_MAX_PER_KEY; i += 1) {
      expect((await POST(post(validCreateBody))).status).toBe(200);
    }
    const blocked = await POST(post(validCreateBody));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
  });
});
