// @vitest-environment node
import { AxiosError } from "axios";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, fetchInvoices } = vi.hoisted(() => ({
  getSession: vi.fn(),
  fetchInvoices: vi.fn(),
}));
vi.mock("@/libs/session", () => ({ getSession }));
vi.mock("@/libs/services/invoice-service", () => ({ fetchInvoices }));
// Token renewal is unit-tested in upstream-request.test.ts; here we pass through
// so the route's own success/error mapping is what's exercised.
vi.mock("@/libs/upstream-request", () => ({
  callWithSession: (session: unknown, call: (s: unknown) => unknown) => call(session),
}));

import { GET } from "./route";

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
