import { useMutation, useQuery } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useToastStore } from "@/hooks/use-toast-store";
import { SUPPRESS_ERROR_TOAST } from "@/libs/query-meta";

import { handleApiError, Providers } from "./providers";

function axiosError(status: number, code?: string): AxiosError {
  const error = new AxiosError("upstream");
  error.response = {
    status,
    data: code ? { error: { code, message: msgFor(code) } } : {},
  } as never;
  return error;
}
function msgFor(code: string) {
  return {
    UPSTREAM_UNAVAILABLE: "A system error occurred...",
    RATE_LIMITED: "Too many attempts...",
  }[code];
}

const assign = vi.fn();
let pathname = "/invoices";

beforeEach(() => {
  assign.mockReset();
  pathname = "/invoices";
  useToastStore.getState().clearToasts();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      get pathname() {
        return pathname;
      },
      assign,
    },
  });
});
afterEach(() => vi.clearAllMocks());

describe("handleApiError", () => {
  it("redirects to /login on a 401 and shows NO toast", () => {
    handleApiError(axiosError(401));
    expect(assign).toHaveBeenCalledWith("/login?reason=session_expired");
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("does NOT redirect when already on /login (loop guard — lesson L9)", () => {
    pathname = "/login";
    handleApiError(axiosError(401));
    expect(assign).not.toHaveBeenCalled();
  });

  it("shows an error toast (no redirect) for a 500 system error", () => {
    handleApiError(axiosError(500, "UPSTREAM_UNAVAILABLE"));
    expect(assign).not.toHaveBeenCalled();
    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0].variant).toBe("error");
    expect(toasts[0].message).toContain("system error");
  });

  it("toasts the code-mapped message for other statuses (e.g. 429)", () => {
    handleApiError(axiosError(429, "RATE_LIMITED"));
    expect(useToastStore.getState().toasts[0].message).toContain("Too many attempts");
  });

  it("toasts a generic message for a non-axios error", () => {
    handleApiError(new Error("boom"));
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it("does NOT toast when the query/mutation opts out (renders its own inline error)", () => {
    handleApiError(axiosError(500, "UPSTREAM_UNAVAILABLE"), { suppressErrorToast: true });
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});

// Integration: prove react-query actually forwards query.meta / mutation.meta into
// handleApiError through the QueryCache/MutationCache wiring (unit tests above only
// call handleApiError directly, so they can't catch a broken meta plumbing).
function FailingQuery({ meta }: { meta?: Record<string, unknown> }) {
  const query = useQuery({
    queryKey: ["boom", meta ? "suppressed" : "plain"],
    queryFn: () => Promise.reject(axiosError(500, "UPSTREAM_UNAVAILABLE")),
    meta,
  });
  return <div>{query.isError ? "errored" : "loading"}</div>;
}

function FailingMutation({ meta }: { meta?: Record<string, unknown> }) {
  const mutation = useMutation({
    mutationFn: () => Promise.reject(axiosError(500, "UPSTREAM_UNAVAILABLE")),
    meta,
  });
  return (
    <button type="button" onClick={() => mutation.mutate()}>
      {mutation.isError ? "m-errored" : "go"}
    </button>
  );
}

describe("Providers — meta reaches the global error handler", () => {
  it("toasts a failing query that did NOT opt out", async () => {
    render(
      <Providers>
        <FailingQuery />
      </Providers>,
    );
    await screen.findByText("errored");
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it("suppresses the toast when the query carries SUPPRESS_ERROR_TOAST (query.meta forwarded)", async () => {
    render(
      <Providers>
        <FailingQuery meta={SUPPRESS_ERROR_TOAST} />
      </Providers>,
    );
    await screen.findByText("errored");
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("suppresses the toast when the mutation opts out (mutation.meta forwarded)", async () => {
    render(
      <Providers>
        <FailingMutation meta={SUPPRESS_ERROR_TOAST} />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    await screen.findByText("m-errored");
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});
