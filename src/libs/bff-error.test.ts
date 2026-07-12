// @vitest-environment node
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { error: errorLog } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("@/libs/logger", () => ({ logger: { error: errorLog } }));

import { bffErrorResponse, isUpstreamAuthError } from "./bff-error";

function axiosError(status?: number, data?: unknown): AxiosError {
  const error = new AxiosError("upstream");
  if (status !== undefined) error.response = { status, data } as never;
  return error;
}

beforeEach(() => errorLog.mockClear());

async function codeOf(res: Response) {
  return (await res.json()).error.code as string;
}

describe("bffErrorResponse", () => {
  it("maps upstream 401/403 to 401 SESSION_EXPIRED (routine — not error-logged)", async () => {
    for (const status of [401, 403]) {
      const res = bffErrorResponse(axiosError(status));
      expect(res.status).toBe(401);
      expect(await codeOf(res)).toBe("SESSION_EXPIRED");
    }
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("error-logs the upstream cause (status + body + context) for a 5xx", () => {
    bffErrorResponse(
      axiosError(500, { errors: [{ code: "007.S00.500.01", message: "db error" }] }),
      "POST /api/invoices",
    );
    expect(errorLog).toHaveBeenCalledTimes(1);
    const [message, ctx] = errorLog.mock.calls[0];
    expect(message).toBe("BFF upstream call failed");
    expect(ctx).toMatchObject({ status: 500, context: "POST /api/invoices" });
    // Passed as the raw object so the logger can key- AND value-redact it recursively.
    expect(JSON.stringify(ctx.upstream)).toContain("007.S00.500.01");
  });

  it("passes through a client-error 4xx status", async () => {
    expect(bffErrorResponse(axiosError(404)).status).toBe(404);
    expect(await codeOf(bffErrorResponse(axiosError(404)))).toBe("NOT_FOUND");
    expect(await codeOf(bffErrorResponse(axiosError(429)))).toBe("RATE_LIMITED");
    expect(await codeOf(bffErrorResponse(axiosError(400)))).toBe("VALIDATION_FAILED");
  });

  it("collapses 5xx to 503 UPSTREAM_UNAVAILABLE", async () => {
    const res = bffErrorResponse(axiosError(502));
    expect(res.status).toBe(503);
    expect(await codeOf(res)).toBe("UPSTREAM_UNAVAILABLE");
  });

  it("treats a network error / non-axios error as 503", async () => {
    expect(bffErrorResponse(axiosError(undefined)).status).toBe(503);
    expect(bffErrorResponse(new Error("boom")).status).toBe(503);
  });
});

describe("isUpstreamAuthError", () => {
  it("is true only for an upstream 401/403 (the session-clearing trigger)", () => {
    expect(isUpstreamAuthError(axiosError(401))).toBe(true);
    expect(isUpstreamAuthError(axiosError(403))).toBe(true);
    expect(isUpstreamAuthError(axiosError(404))).toBe(false);
    expect(isUpstreamAuthError(axiosError(502))).toBe(false);
    expect(isUpstreamAuthError(axiosError(undefined))).toBe(false);
    expect(isUpstreamAuthError(new Error("boom"))).toBe(false);
  });
});
