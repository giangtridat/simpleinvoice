import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  upstreamApiClient,
  getAuthBaseUrl,
  getApiBaseUrl,
  getClientId,
  getClientSecret,
  FakeUpstreamUnavailableError,
} = vi.hoisted(() => ({
  upstreamApiClient: { post: vi.fn(), get: vi.fn() },
  getAuthBaseUrl: vi.fn(() => "https://auth.example"),
  getApiBaseUrl: vi.fn(() => "https://api.example"),
  getClientId: vi.fn(() => "client-id"),
  getClientSecret: vi.fn(() => "client-secret"),
  FakeUpstreamUnavailableError: class extends Error {},
}));

vi.mock("./upstream-client", () => ({
  upstreamApiClient,
  getAuthBaseUrl,
  getApiBaseUrl,
  getClientId,
  getClientSecret,
  UpstreamUnavailableError: FakeUpstreamUnavailableError,
}));

import { authenticate, AuthError, refreshSession, UpstreamUnavailableError } from "./auth-service";

function axiosErrorWithStatus(status: number): AxiosError {
  const error = new AxiosError("upstream error");
  error.response = { status } as never;
  return error;
}

describe("authenticate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthBaseUrl.mockReturnValue("https://auth.example");
    getApiBaseUrl.mockReturnValue("https://api.example");
    getClientId.mockReturnValue("client-id");
    getClientSecret.mockReturnValue("client-secret");
  });

  it("returns a session payload on success (no tokens leaked in shape)", async () => {
    upstreamApiClient.post.mockResolvedValue({
      data: { access_token: "at", refresh_token: "rt", expires_in: 1800 },
    });
    upstreamApiClient.get.mockResolvedValue({
      data: {
        userId: "u-1",
        memberships: [{ token: "org-token", organisationId: "org-9" }],
        firstName: "Jane",
        lastName: "Doe",
      },
    });

    const session = await authenticate("jane", "pw");
    expect(session.userId).toBe("u-1");
    expect(session.accessToken).toBe("at");
    expect(session.refreshToken).toBe("rt");
    expect(session.orgToken).toBe("org-token");
    expect(session.organisationId).toBe("org-9");
    expect(session.userName).toBe("Jane Doe");
    expect(session.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("reads membership from a `{ data: { ... } }` wrapper and falls back to username", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: { access_token: "at" } });
    upstreamApiClient.get.mockResolvedValue({
      data: { data: { userId: "u-1", memberships: [{ token: "org-2" }] } },
    });

    const session = await authenticate("jane", "pw");
    expect(session.orgToken).toBe("org-2");
    expect(session.userName).toBe("jane"); // no firstName/lastName → fallback
  });

  it("defaults the token lifetime when expires_in is missing or non-positive", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: { access_token: "at", expires_in: 0 } });
    upstreamApiClient.get.mockResolvedValue({
      data: { userId: "u-1", memberships: [{ token: "o" }] },
    });

    const nowSeconds = Math.floor(Date.now() / 1000);
    const session = await authenticate("jane", "pw");
    expect(session.expiresAt).toBeGreaterThan(nowSeconds + 60); // not "already expired"
  });

  it("throws AuthError when upstream rejects the credentials (401)", async () => {
    upstreamApiClient.post.mockRejectedValue(axiosErrorWithStatus(401));
    await expect(authenticate("jane", "wrong")).rejects.toBeInstanceOf(AuthError);
  });

  it("throws UpstreamUnavailableError on an upstream 5xx", async () => {
    upstreamApiClient.post.mockRejectedValue(axiosErrorWithStatus(503));
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("throws UpstreamUnavailableError on a network error (no response)", async () => {
    upstreamApiClient.post.mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("throws UpstreamUnavailableError when a base URL is missing (config, not credentials)", async () => {
    getAuthBaseUrl.mockImplementation(() => {
      throw new FakeUpstreamUnavailableError("Missing AUTH_BASE_URL");
    });
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("throws UpstreamUnavailableError when client credentials are missing", async () => {
    getClientId.mockImplementation(() => {
      throw new FakeUpstreamUnavailableError("Missing CLIENT_ID");
    });
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("throws AuthError when the membership has no org token", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: { access_token: "at" } });
    upstreamApiClient.get.mockResolvedValue({ data: { memberships: [] } });
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(AuthError);
  });

  it("throws AuthError when access_token is not a string", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: { access_token: 12345 } });
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(AuthError);
  });

  it("fails closed when the profile has an org token but no userId (no empty identity)", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: { access_token: "at" } });
    // Valid org token but missing userId — must NOT yield a session with userId "".
    upstreamApiClient.get.mockResolvedValue({ data: { memberships: [{ token: "org-x" }] } });
    await expect(authenticate("jane", "pw")).rejects.toBeInstanceOf(AuthError);
  });
});

const staleSession = {
  accessToken: "old-at", // ALLOW_FAKE_SECRET
  userId: "u-1",
  refreshToken: "old-rt", // ALLOW_FAKE_SECRET
  orgToken: "old-ot", // ALLOW_FAKE_SECRET
  organisationId: "org-9",
  userName: "Jane Doe",
  expiresAt: Math.floor(Date.now() / 1000) - 60,
};

describe("refreshSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthBaseUrl.mockReturnValue("https://auth.example");
    getApiBaseUrl.mockReturnValue("https://api.example");
    getClientId.mockReturnValue("client-id");
    getClientSecret.mockReturnValue("client-secret");
  });

  it("returns null (no upstream call) when the session has no refresh token", async () => {
    const result = await refreshSession({ ...staleSession, refreshToken: "" });
    expect(result).toBeNull();
    expect(upstreamApiClient.post).not.toHaveBeenCalled();
  });

  it("exchanges the refresh token and rebuilds a full, fresh session (incl. rotated refresh + org token)", async () => {
    upstreamApiClient.post.mockResolvedValue({
      data: { access_token: "new-at", refresh_token: "new-rt", expires_in: 3600 },
    });
    upstreamApiClient.get.mockResolvedValue({
      data: {
        userId: "u-1",
        memberships: [{ token: "new-ot", organisationId: "org-9" }],
        firstName: "Jane",
      },
    });

    const result = await refreshSession(staleSession);

    expect(result).toMatchObject({
      accessToken: "new-at",
      userId: "u-1", // re-extracted from /users/me on refresh
      refreshToken: "new-rt", // rotated value kept
      orgToken: "new-ot", // org token refreshed too
    });
    // The grant sent was a refresh_token grant.
    const body = upstreamApiClient.post.mock.calls[0][1] as string;
    expect(body).toContain("grant_type=refresh_token");
    expect(body).toContain("refresh_token=old-rt");
  });

  it("keeps the old refresh token if the response omits a rotated one", async () => {
    upstreamApiClient.post.mockResolvedValue({
      data: { access_token: "new-at", expires_in: 3600 },
    });
    upstreamApiClient.get.mockResolvedValue({
      data: { userId: "u-1", memberships: [{ token: "new-ot" }] },
    });

    const result = await refreshSession(staleSession);
    expect(result?.refreshToken).toBe("old-rt");
  });

  it("returns null (never throws) when the refresh grant fails", async () => {
    upstreamApiClient.post.mockRejectedValue(axiosErrorWithStatus(400));
    await expect(refreshSession(staleSession)).resolves.toBeNull();
  });

  it("returns null when the refreshed profile has no org token", async () => {
    upstreamApiClient.post.mockResolvedValue({ data: { access_token: "new-at" } });
    upstreamApiClient.get.mockResolvedValue({ data: { memberships: [] } });
    await expect(refreshSession(staleSession)).resolves.toBeNull();
  });
});
