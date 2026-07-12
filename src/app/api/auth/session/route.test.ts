import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, clearSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
  clearSession: vi.fn(),
}));
vi.mock("@/libs/session", () => ({ getSession, clearSession }));

import { GET } from "./route";

describe("GET /api/auth/session", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns 401 and clears the cookie when there is no valid session", async () => {
    getSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(clearSession).toHaveBeenCalledOnce();
  });

  it("returns only { user } (no token) for a valid session", async () => {
    getSession.mockResolvedValue({
      accessToken: "SECRET-ACCESS", // ALLOW_FAKE_SECRET
      refreshToken: "SECRET-REFRESH", // ALLOW_FAKE_SECRET
      orgToken: "SECRET-ORG", // ALLOW_FAKE_SECRET
      organisationId: "org-1",
      userName: "Jane",
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });
    const res = await GET();
    expect(res.status).toBe(200);
    const raw = JSON.stringify(await res.json());
    expect(raw).toContain("Jane");
    expect(raw).not.toContain("SECRET-ACCESS");
    expect(raw).not.toContain("SECRET-ORG");
  });
});
