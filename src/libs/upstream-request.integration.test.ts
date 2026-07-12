// @vitest-environment node
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * INTEGRATION test for the mid-session token-expiry chain — the seam where the
 * repo's nastiest bugs lived (L9 redirect loop, L11 concurrent-refresh logout,
 * L13 cookie-dies-with-token). Unlike upstream-request.test.ts (which mocks
 * refreshSession), this wires the REAL `callWithSession` → REAL
 * `auth-service.refreshSession`, mocking only the HTTP boundary and the cookie
 * persistence. So it exercises: valid-but-expiring session → upstream 401 →
 * refresh-token exchange → re-seal → retry → success; and refresh-fails → clear
 * cookie → rethrow (which the route maps to SESSION_EXPIRED).
 */
const {
  upstreamApiClient,
  getAuthBaseUrl,
  getApiBaseUrl,
  getClientId,
  getClientSecret,
  buildUpstreamAuthHeaders,
  setSession,
  clearSession,
} = vi.hoisted(() => ({
  upstreamApiClient: { post: vi.fn(), get: vi.fn() },
  getAuthBaseUrl: vi.fn(() => "https://auth.example"),
  getApiBaseUrl: vi.fn(() => "https://api.example"),
  getClientId: vi.fn(() => "client-id"),
  getClientSecret: vi.fn(() => "client-secret"), // ALLOW_FAKE_SECRET
  buildUpstreamAuthHeaders: vi.fn(() => ({ Authorization: "Bearer x" })), // ALLOW_FAKE_SECRET
  setSession: vi.fn(),
  clearSession: vi.fn(),
}));
vi.mock("./upstream-client", () => ({
  upstreamApiClient,
  getAuthBaseUrl,
  getApiBaseUrl,
  getClientId,
  getClientSecret,
  buildUpstreamAuthHeaders,
}));
vi.mock("./session", () => ({ setSession, clearSession }));

import { callWithSession } from "./upstream-request"; // uses the REAL refreshSession

// A decryptable session whose ACCESS token is already rejected upstream — the
// classic "cookie still valid, upstream token dead" state (L13).
const expiringSession = {
  accessToken: "old-at", // ALLOW_FAKE_SECRET
  refreshToken: "old-rt", // ALLOW_FAKE_SECRET
  orgToken: "old-ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userId: "u-1",
  userName: "U",
  expiresAt: 0,
};

function axios401(): AxiosError {
  const error = new AxiosError("upstream");
  error.response = { status: 401 } as never;
  return error;
}

beforeEach(() => vi.clearAllMocks());

describe("mid-session token expiry (real callWithSession + real refreshSession)", () => {
  it("silently refreshes on a 401, re-seals with the ROTATED tokens, and retries once", async () => {
    upstreamApiClient.post.mockResolvedValue({
      data: { access_token: "new-at", refresh_token: "new-rt", expires_in: 3600 },
    });
    upstreamApiClient.get.mockResolvedValue({
      data: { userId: "u-1", memberships: [{ token: "new-ot", organisationId: "org" }] },
    });
    const call = vi.fn().mockRejectedValueOnce(axios401()).mockResolvedValueOnce("invoices");

    const result = await callWithSession(expiringSession, call);

    expect(result).toBe("invoices");
    // A refresh-token grant was sent with the OLD refresh token.
    const grantBody = upstreamApiClient.post.mock.calls[0][1] as string;
    expect(grantBody).toContain("grant_type=refresh_token");
    expect(grantBody).toContain("refresh_token=old-rt");
    // Cookie re-sealed with the NEW access + rotated refresh + fresh org token (L10).
    expect(setSession).toHaveBeenCalledOnce();
    expect(setSession.mock.calls[0][0]).toMatchObject({
      accessToken: "new-at",
      refreshToken: "new-rt",
      orgToken: "new-ot",
    });
    // Retried with the refreshed session; the user was NOT logged out.
    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[1][0]).toMatchObject({ accessToken: "new-at" });
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("clears the cookie and rethrows (→ SESSION_EXPIRED) when the refresh token is dead", async () => {
    upstreamApiClient.post.mockRejectedValue(axios401()); // rotated/dead refresh token
    const call = vi.fn().mockRejectedValue(axios401());

    await expect(callWithSession(expiringSession, call)).rejects.toBeInstanceOf(AxiosError);
    // Session dropped so the proxy can't bounce the /login redirect (L9); no retry.
    expect(clearSession).toHaveBeenCalledOnce();
    expect(setSession).not.toHaveBeenCalled();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("de-duplicates concurrent refreshes to ONE grant (single-flight, L11)", async () => {
    upstreamApiClient.post.mockResolvedValue({
      data: { access_token: "new-at", refresh_token: "new-rt", expires_in: 3600 },
    });
    upstreamApiClient.get.mockResolvedValue({
      data: { userId: "u-1", memberships: [{ token: "new-ot", organisationId: "org" }] },
    });
    const callA = vi.fn().mockRejectedValueOnce(axios401()).mockResolvedValueOnce("A");
    const callB = vi.fn().mockRejectedValueOnce(axios401()).mockResolvedValueOnce("B");

    const [a, b] = await Promise.all([
      callWithSession(expiringSession, callA),
      callWithSession(expiringSession, callB),
    ]);

    expect([a, b]).toEqual(["A", "B"]);
    // Both 401s shared ONE refresh-token exchange (not two → no rotation race).
    expect(upstreamApiClient.post).toHaveBeenCalledTimes(1);
    expect(clearSession).not.toHaveBeenCalled();
  });
});
