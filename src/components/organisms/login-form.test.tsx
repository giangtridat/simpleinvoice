import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bffApiClient } from "@/libs/api-handler";

import { LoginForm } from "./login-form";

const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

function renderLoginForm() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <LoginForm />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  replaceMock.mockReset();
});

describe("LoginForm", () => {
  it("shows client-side validation errors and does not call the API on empty submit", async () => {
    const postSpy = vi.spyOn(bffApiClient, "post");
    renderLoginForm();

    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText("Username is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it("submits valid credentials and redirects to the invoice list", async () => {
    vi.spyOn(bffApiClient, "post").mockResolvedValue({
      data: { user: { name: "Jane", organisationId: "org-1" } },
    });
    renderLoginForm();

    await userEvent.type(screen.getByLabelText(/username/i), "jane");
    await userEvent.type(screen.getByLabelText(/password/i), "secret1");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/invoices"));
  });

  it("shows the server's generic error message on a failed login", async () => {
    const axiosError = new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 401,
      data: { error: { code: "INVALID_CREDENTIALS", message: "Invalid username or password." } },
    } as never);
    vi.spyOn(bffApiClient, "post").mockRejectedValue(axiosError);
    renderLoginForm();

    await userEvent.type(screen.getByLabelText(/username/i), "jane");
    await userEvent.type(screen.getByLabelText(/password/i), "wrongpw");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid username or password.");
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
