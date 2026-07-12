// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/libs/api-handler", () => ({ bffApiClient: { get } }));

import { fetchInvoiceList } from "./invoice-list-actions";
import type { InvoiceListParams } from "@/shared/invoice";

const base: InvoiceListParams = {
  pageNum: 1,
  pageSize: 10,
  sortBy: "INVOICE_DATE",
  ordering: "DESCENDING",
};

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({ data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } } });
});

describe("fetchInvoiceList → BFF request params", () => {
  it("forwards EVERY param incl. the date range (regression: fromDate/toDate were dropped)", async () => {
    await fetchInvoiceList({
      ...base,
      pageNum: 2,
      status: "Paid",
      keyword: "INV",
      fromDate: "2026-06-01",
      toDate: "2026-06-30",
    });
    const config = get.mock.calls[0][1];
    expect(config.params).toMatchObject({
      pageNum: 2,
      sortBy: "INVOICE_DATE",
      status: "Paid",
      keyword: "INV",
      fromDate: "2026-06-01",
      toDate: "2026-06-30",
    });
  });

  it("omits absent optional params", async () => {
    await fetchInvoiceList(base);
    const config = get.mock.calls[0][1];
    expect(config.params).not.toHaveProperty("fromDate");
    expect(config.params).not.toHaveProperty("toDate");
    expect(config.params).not.toHaveProperty("status");
    expect(config.params).not.toHaveProperty("keyword");
  });
});
