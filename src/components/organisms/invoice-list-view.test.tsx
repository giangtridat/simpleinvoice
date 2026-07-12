import { render, screen } from "@testing-library/react";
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
  useInvoiceListQuery: () => useInvoiceListQuery(),
}));

import { InvoiceListView } from "./invoice-list-view";

afterEach(() => {
  pushMock.mockReset();
  replaceMock.mockReset();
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

  it("reflects the URL filters on mount (F5 / deep-link): controls show the query state", () => {
    currentSearch = new URLSearchParams("status=Cancelled&fromDate=2026-06-01&toDate=2026-06-30");
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    expect(screen.getByLabelText("Filter by status")).toHaveValue("Cancelled");
    expect(screen.getByLabelText("Invoice date from")).toHaveValue("2026-06-01");
    expect(screen.getByLabelText("Invoice date to")).toHaveValue("2026-06-30");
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
    // All filters/search dropped → clean URL (defaults omitted).
    expect(replaceMock).toHaveBeenCalledWith("/invoices");
  });

  it("hides the Clear filters button when no filter is active", () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    expect(screen.queryByRole("button", { name: /clear filters/i })).not.toBeInTheDocument();
  });

  it("replaces (not pushes) a status filter into the URL", async () => {
    useInvoiceListQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: { invoices: [], paging: { pageNum: 1, pageSize: 10, total: 0 } },
    });
    render(<InvoiceListView />);
    await userEvent.selectOptions(screen.getByLabelText("Filter by status"), "Paid");
    expect(replaceMock).toHaveBeenCalledWith("/invoices?status=Paid");
    expect(pushMock).not.toHaveBeenCalled();
  });
});
