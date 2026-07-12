// @vitest-environment node
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshSession, setSession, clearSession } = vi.hoisted(() => ({
  refreshSession: vi.fn(),
  setSession: vi.fn(),
  clearSession: vi.fn(),
}));
vi.mock("./auth-service", () => ({ refreshSession }));
vi.mock("./session", () => ({ setSession, clearSession }));

import { callWithSession } from "./upstream-request";

const session = {
  accessToken: "at", // ALLOW_FAKE_SECRET
  userId: "u-1",
  refreshToken: "rt", // ALLOW_FAKE_SECRET
  orgToken: "ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userName: "U",
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
};
const refreshed = { ...session, accessToken: "at2", refreshToken: "rt2" }; // ALLOW_FAKE_SECRET

function authError() {
  const error = new AxiosError("unauthorized");
  error.response = { status: 401 } as never;
  return error;
}
function serverError() {
  const error = new AxiosError("boom");
  error.response = { status: 502 } as never;
  return error;
}

describe("callWithSession", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the result without refreshing when the call succeeds", async () => {
    const call = vi.fn().mockResolvedValue("ok");
    const result = await callWithSession(session, call);
    expect(result).toBe("ok");
    expect(call).toHaveBeenCalledWith(session);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it("does NOT refresh on a non-auth error — it rethrows untouched", async () => {
    const error = serverError();
    const call = vi.fn().mockRejectedValue(error);
    await expect(callWithSession(session, call)).rejects.toBe(error);
    expect(refreshSession).not.toHaveBeenCalled();
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("on a 401: refreshes, re-seals the cookie, and retries once with the fresh session", async () => {
    refreshSession.mockResolvedValue(refreshed);
    const call = vi
      .fn()
      .mockRejectedValueOnce(authError())
      .mockResolvedValueOnce("ok-after-refresh");

    const result = await callWithSession(session, call);

    expect(result).toBe("ok-after-refresh");
    expect(refreshSession).toHaveBeenCalledWith(session);
    expect(setSession).toHaveBeenCalledOnce();
    expect(call).toHaveBeenNthCalledWith(2, refreshed);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("on a 401 with no possible refresh: clears the session and rethrows", async () => {
    refreshSession.mockResolvedValue(null);
    const call = vi.fn().mockRejectedValue(authError());

    await expect(callWithSession(session, call)).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(clearSession).toHaveBeenCalledOnce();
    expect(setSession).not.toHaveBeenCalled();
  });

  it("if the refreshed token is STILL rejected: clears the session and rethrows", async () => {
    refreshSession.mockResolvedValue(refreshed);
    const call = vi.fn().mockRejectedValue(authError());

    await expect(callWithSession(session, call)).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(setSession).toHaveBeenCalledOnce();
    expect(clearSession).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("does NOT clear the session if the retry fails with a non-auth error (transient 5xx after refresh)", async () => {
    refreshSession.mockResolvedValue(refreshed);
    const call = vi.fn().mockRejectedValueOnce(authError()).mockRejectedValueOnce(serverError());

    await expect(callWithSession(session, call)).rejects.toMatchObject({
      response: { status: 502 },
    });
    expect(setSession).toHaveBeenCalledOnce();
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("single-flights concurrent 401s: refreshes ONCE and both callers get the fresh session", async () => {
    // The rotating refresh token means a second exchange would fail — so the guard
    // must collapse concurrent refreshes into one shared exchange.
    let resolveRefresh: (value: typeof refreshed) => void = () => {};
    refreshSession.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );
    const callA = vi.fn().mockRejectedValueOnce(authError()).mockResolvedValueOnce("A");
    const callB = vi.fn().mockRejectedValueOnce(authError()).mockResolvedValueOnce("B");

    const pA = callWithSession(session, callA);
    const pB = callWithSession(session, callB);
    // Let both reach the (shared) refresh before it resolves.
    await Promise.resolve();
    resolveRefresh(refreshed);

    expect(await pA).toBe("A");
    expect(await pB).toBe("B");
    expect(refreshSession).toHaveBeenCalledTimes(1); // ← the whole point
    expect(callA).toHaveBeenNthCalledWith(2, refreshed);
    expect(callB).toHaveBeenNthCalledWith(2, refreshed);
    expect(clearSession).not.toHaveBeenCalled();
  });
});
