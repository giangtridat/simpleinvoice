import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useToastStore } from "@/hooks/use-toast-store";
import { bffApiClient } from "@/libs/api-handler";

import { InvoiceCreateForm } from "./invoice-create-form";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock }) }));

function renderForm() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <InvoiceCreateForm />
    </QueryClientProvider>,
  );
}

function fillRequiredFields() {
  const values: Record<string, string> = {
    "Invoice description": "Consulting services",
    "First name": "Jane",
    "Last name": "Doe",
    Email: "jane@example.com",
    "Mobile number": "+6591234567",
    "Premise / street": "10 High Street",
    City: "London",
    "State / county": "London",
    "Country code": "GB",
    Postcode: "SW1A 1AA",
    "Account name": "Simple Invoice Ltd",
    "Account number": "12345678",
    "Sort code": "09-01-01",
    "Item name": "Consulting",
    "Item description": "One consulting engagement",
    Rate: "100.25",
  };
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  pushMock.mockReset();
  useToastStore.getState().clearToasts();
});

describe("InvoiceCreateForm", () => {
  it("shows accessible client errors and focuses the first invalid field", async () => {
    const postSpy = vi.spyOn(bffApiClient, "post");
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Create invoice" }));

    // Per-field messages (not a shared "This field is required.") + a top-of-form summary.
    expect(await screen.findByText("Invoice description is required.")).toBeInTheDocument();
    expect(screen.getByText("First name is required.")).toBeInTheDocument();
    expect(
      screen.getByText("Please correct the highlighted fields and try again."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Invoice description")).toHaveFocus();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it("submits one valid line item, confirms success, invalidates, and navigates", async () => {
    const postSpy = vi.spyOn(bffApiClient, "post").mockResolvedValue({
      data: { invoiceNumber: "INV-1", invoiceReference: "#1" },
    });
    renderForm();
    fillRequiredFields();
    await userEvent.click(screen.getByRole("button", { name: "Create invoice" }));

    await waitFor(() => expect(postSpy).toHaveBeenCalledTimes(1));
    expect(postSpy.mock.calls[0][0]).toBe("/api/invoices");
    expect(postSpy.mock.calls[0][1]).toMatchObject({
      customerEmail: "jane@example.com",
      itemName: "Consulting",
      itemQuantity: "1",
      itemRate: "100.25",
    });
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/invoices"));
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      variant: "success",
      message: "Invoice created successfully.",
    });
  });

  it("trims leading/trailing whitespace before submitting (e.g. \" Archie  \")", async () => {
    const postSpy = vi.spyOn(bffApiClient, "post").mockResolvedValue({
      data: { invoiceNumber: "INV-1", invoiceReference: "#1" },
    });
    renderForm();
    fillRequiredFields();
    fireEvent.change(screen.getByLabelText("First name", { exact: true }), {
      target: { value: "  Archie  " },
    });
    await userEvent.click(screen.getByRole("button", { name: "Create invoice" }));

    await waitFor(() => expect(postSpy).toHaveBeenCalledTimes(1));
    expect(postSpy.mock.calls[0][1]).toMatchObject({ customerFirstName: "Archie" });
    // The field also reflects the trimmed value.
    expect(screen.getByLabelText("First name", { exact: true })).toHaveValue("Archie");
  });

  it("auto-inserts the sort-code hyphens as you type and caps at 6 digits", () => {
    renderForm();
    const sortCode = screen.getByLabelText("Sort code", { exact: true });
    fireEvent.change(sortCode, { target: { value: "0901" } });
    expect(sortCode).toHaveValue("09-01");
    fireEvent.change(sortCode, { target: { value: "090101" } });
    expect(sortCode).toHaveValue("09-01-01");
    // A 7th digit is ignored (max 6).
    fireEvent.change(sortCode, { target: { value: "09-01-019" } });
    expect(sortCode).toHaveValue("09-01-01");
  });

  it("keeps all digits of a separator-formatted account-number paste (no maxLength truncation)", () => {
    renderForm();
    const account = screen.getByLabelText("Account number", { exact: true });
    fireEvent.change(account, { target: { value: "1234-5678-9012-3456-78" } });
    expect(account).toHaveValue("123456789012345678"); // 18 digits, none dropped
  });

  it("fires exactly one request for a same-tick double submit (synchronous latch)", async () => {
    const postSpy = vi.spyOn(bffApiClient, "post").mockResolvedValue({
      data: { invoiceNumber: "INV-1", invoiceReference: "#1" },
    });
    const { container } = renderForm();
    fillRequiredFields();
    const form = container.querySelector("form")!;
    // Two submits dispatched before React commits the pending state — only the
    // synchronous isSubmittingRef latch (not `isPending`) can stop the second.
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(postSpy).toHaveBeenCalledTimes(1));
  });

  it("confirms success + navigates even if the list refetch/invalidation rejects (L20)", async () => {
    vi.spyOn(bffApiClient, "post").mockResolvedValue({
      data: { invoiceNumber: "INV-1", invoiceReference: "#1" },
    });
    // The post-success invalidation is fire-and-forget: a rejection must NOT turn
    // a real create into an error banner.
    vi.spyOn(QueryClient.prototype, "invalidateQueries").mockRejectedValue(new Error("refetch"));
    renderForm();
    fillRequiredFields();
    await userEvent.click(screen.getByRole("button", { name: "Create invoice" }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/invoices"));
    expect(useToastStore.getState().toasts[0]).toMatchObject({ variant: "success" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("disables the submit button while the mutation is pending", async () => {
    vi.spyOn(bffApiClient, "post").mockImplementation(() => new Promise(() => {}));
    renderForm();
    fillRequiredFields();
    await userEvent.click(screen.getByRole("button", { name: "Create invoice" }));

    expect(await screen.findByRole("button", { name: "Creating invoice…" })).toBeDisabled();
  });
});
