import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentSearch = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => "/invoices",
  useSearchParams: () => currentSearch,
}));

const useInvoiceListQuery = vi.fn();
vi.mock("@/page-actions/invoice-list-actions", () => ({
  useInvoiceListQuery: (...args: unknown[]) => useInvoiceListQuery(...args),
}));

import { InvoiceListView } from "./invoice-list-view";
import { getCurrentMonthDateRange } from "@/helpers/invoice-query";

afterEach(() => {
  pushMock.mockReset();
  replaceMock.mockReset();
  useInvoiceListQuery.mockReset();
  currentSearch = new URLSearchParams();
});

describe("InvoiceListView", () => {
  it("shows a loading state on the first fetch (visible + announced)", () => {
    useInvoiceListQuery.mockReturnValue({ isPending: true, isError: false });
    render(<InvoiceListView />);
    expect(screen.getAllByText("Loading invoices…").length).toBeGreaterThan(0);
    expect(screen.getByRole("status")).toHaveTextContent("Loading invoices…");
  });

  it("shows an error with a retry action", () => {
    const refetch = vi.fn();
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error("boom"),
      refetch,
    });
    render(<InvoiceListView />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("shows an empty state when there are no invoices (visible + announced)", () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    expect(screen.getAllByText(/no invoices found/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("status")).toHaveTextContent(/no invoices found/i);
  });

  it("offers a working way back when the current page overflows the results", async () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 5, pageSize: 10, total: 12 } },
    });
    render(<InvoiceListView />);
    expect(screen.getAllByText(/this page is empty/i).length).toBeGreaterThan(0);
    // total 12 / pageSize 10 → last page is 2 → paging navigation uses push.
    await userEvent.click(screen.getByRole("button", { name: /go to last page/i }));
    expect(pushMock).toHaveBeenCalledWith("/invoices?pageNum=2");
  });

  it("renders invoices and pagination when there is data", () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      data: {
        invoices: [
          {
            id: "1",
            invoiceNumber: "INV1",
            invoiceReference: "#1",
            customerName: "Jane Doe",
            currency: "GBP",
            totalAmount: 1000,
            status: "Paid",
            invoiceDate: "2021-05-27",
            dueDate: "2021-06-04",
          },
        ],
        paging: { pageNum: 1, pageSize: 10, total: 1 },
      },
    });
    render(<InvoiceListView />);
    expect(screen.getAllByText("INV1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("GBP 1,000.00").length).toBeGreaterThan(0);
    expect(screen.getByRole("navigation", { name: /pagination/i })).toBeInTheDocument();
  });

  it("sorts by a column when its header is clicked (and toggles the active one's direction)", async () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      data: {
        invoices: [
          {
            id: "1",
            invoiceNumber: "INV1",
            invoiceReference: "#1",
            customerName: "Jane Doe",
            currency: "GBP",
            totalAmount: 1000,
            status: "Due",
            invoiceDate: "2021-05-27",
            dueDate: "2021-06-04",
          },
        ],
        paging: { pageNum: 1, pageSize: 10, total: 1 },
      },
    });
    render(<InvoiceListView />);
    // Default sort is INVOICE_DATE DESC → clicking "Date" flips it to ASC.
    await userEvent.click(screen.getByRole("button", { name: "Date" }));
    expect(replaceMock).toHaveBeenCalledWith("/invoices?ordering=ASCENDING");
    // Clicking "Due" switches the field (defaults to DESC).
    await userEvent.click(screen.getByRole("button", { name: "Due" }));
    expect(replaceMock).toHaveBeenCalledWith("/invoices?sortBy=DUE_DATE");
  });

  it("reflects deep-link filters during normal navigation", () => {
    currentSearch = new URLSearchParams("status=Cancelled&fromDate=2026-06-01&toDate=2026-06-30");
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    expect(screen.getByLabelText("Status")).toHaveValue("Cancelled");
    expect(screen.getByLabelText("Invoice date from")).toHaveValue("2026-06-01");
    expect(screen.getByLabelText("Invoice date to")).toHaveValue("2026-06-30");
  });

  it("resets once on reload, then allows filters to be cleared normally", async () => {
    currentSearch = new URLSearchParams(
      "status=Paid&ordering=ASCENDING&fromDate=2026-06-01&toDate=2026-06-30&pageNum=3",
    );
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 3, pageSize: 10, total: 0 } },
    });

    const original = Object.getOwnPropertyDescriptor(window.performance, "getEntriesByType");
    Object.defineProperty(window.performance, "getEntriesByType", {
      configurable: true,
      value: vi.fn(() => [{ type: "reload" }]),
    });

    try {
      const { rerender } = render(<InvoiceListView />);
      expect(replaceMock).toHaveBeenCalledWith("/invoices");
      expect(useInvoiceListQuery).toHaveBeenLastCalledWith(expect.any(Object), {
        enabled: false,
      });

      // Simulate Next applying the reload reset before the user interacts.
      currentSearch = new URLSearchParams();
      rerender(<InvoiceListView />);
      await waitFor(() =>
        expect(useInvoiceListQuery).toHaveBeenLastCalledWith(expect.any(Object), {
          enabled: true,
        }),
      );

      // The navigation entry remains type=reload, but a later Clear action must
      // not be mistaken for another F5 and reset back to the current month.
      await userEvent.click(screen.getByRole("button", { name: /clear filters/i }));
      expect(replaceMock).toHaveBeenLastCalledWith("/invoices?dateRange=all");

      currentSearch = new URLSearchParams("dateRange=all");
      rerender(<InvoiceListView />);
      expect(replaceMock).toHaveBeenCalledTimes(2);
    } finally {
      if (original) Object.defineProperty(window.performance, "getEntriesByType", original);
      else delete (window.performance as Partial<Performance>).getEntriesByType;
    }
  });

  it("shows a Clear filters button that resets search + filters to default", async () => {
    currentSearch = new URLSearchParams("status=Cancelled&keyword=INV&fromDate=2026-06-01");
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    await userEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    // All filters/search dropped; dateRange=all distinguishes this from the
    // initial current-month default.
    expect(replaceMock).toHaveBeenCalledWith("/invoices?dateRange=all");
  });

  it("defaults the date filter to the current month", () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    const currentMonth = getCurrentMonthDateRange();
    expect(screen.getByLabelText("Invoice date from")).toHaveValue(currentMonth.fromDate);
    expect(screen.getByLabelText("Invoice date to")).toHaveValue(currentMonth.toDate);
    expect(screen.getByRole("button", { name: /clear filters/i })).toBeInTheDocument();
  });

  it("replaces (not pushes) a status filter into the URL", async () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    await userEvent.selectOptions(screen.getByLabelText("Status"), "Paid");
    expect(replaceMock).toHaveBeenCalledWith("/invoices?status=Paid");
    expect(pushMock).not.toHaveBeenCalled();
  });
});
