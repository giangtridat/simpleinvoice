// @vitest-environment node
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, fetchUserProfile } = vi.hoisted(() => ({
  getSession: vi.fn(),
  fetchUserProfile: vi.fn(),
}));
vi.mock("@/libs/session", () => ({ getSession }));
vi.mock("@/libs/services/profile-service", () => ({ fetchUserProfile }));
// Token renewal is unit-tested in upstream-request.test.ts; pass through here.
vi.mock("@/libs/upstream-request", () => ({
  callWithSession: (session: unknown, call: (s: unknown) => unknown) => call(session),
}));

import { GET } from "./route";

const validSession = {
  accessToken: "at", // ALLOW_FAKE_SECRET
  orgToken: "ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userName: "U",
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
};

function axiosError(status: number): AxiosError {
  const error = new AxiosError("upstream");
  error.response = { status } as never;
  return error;
}

describe("GET /api/profile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401s when there is no session (defense in depth)", async () => {
    getSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(fetchUserProfile).not.toHaveBeenCalled();
  });

  it("returns the normalized profile on success", async () => {
    getSession.mockResolvedValue(validSession);
    fetchUserProfile.mockResolvedValue({ fullName: "James Vand", memberships: [] });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ fullName: "James Vand" });
  });

  it("maps an upstream 401/403 to 401 (session expired)", async () => {
    getSession.mockResolvedValue(validSession);
    fetchUserProfile.mockRejectedValue(axiosError(401));
    const res = await GET();
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("SESSION_EXPIRED");
  });

  it("collapses an upstream 5xx to 503", async () => {
    getSession.mockResolvedValue(validSession);
    fetchUserProfile.mockRejectedValue(axiosError(503));
    const res = await GET();
    expect(res.status).toBe(503);
  });
});
