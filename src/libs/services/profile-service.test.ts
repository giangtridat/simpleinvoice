import { beforeEach, describe, expect, it, vi } from "vitest";

const { upstreamApiClient, getApiBaseUrl, buildUpstreamAuthHeaders } = vi.hoisted(() => ({
  upstreamApiClient: { get: vi.fn() },
  getApiBaseUrl: vi.fn(() => "https://api.example"),
  buildUpstreamAuthHeaders: vi.fn(() => ({ Authorization: "Bearer x", "org-token": "y" })), // ALLOW_FAKE_SECRET
}));
vi.mock("../upstream-client", () => ({
  upstreamApiClient,
  getApiBaseUrl,
  buildUpstreamAuthHeaders,
}));

import { fetchUserProfile, normalizeUserProfile } from "./profile-service";

const session = {
  accessToken: "at", // ALLOW_FAKE_SECRET
  userId: "u-1",
  refreshToken: "rt", // ALLOW_FAKE_SECRET
  orgToken: "ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userName: "U",
  expiresAt: 0,
};

const rawMe = {
  data: {
    firstName: "James",
    lastName: "Vand",
    nickName: "James",
    fullName: "James Vand",
    mobileNumber: "94756921275",
    status: "Active",
    lastLoginAt: "2026-07-12T09:07:27.718",
    cif: "8900098887",
    listCustomFields: [
      { customKey: "phoneVerified", customValue: "false" },
      { customKey: "emailVerified", customValue: "true" },
    ],
    memberships: [
      {
        organisationId: "org-1",
        organisationName: "James Corp",
        roleName: "OrganisationOwner",
        organisationRole: "MERCHANT",
        token: "SUPER-SECRET-ORG-TOKEN", // ALLOW_FAKE_SECRET
      },
    ],
  },
};

describe("normalizeUserProfile", () => {
  it("maps the safe display fields and parses verification flags", () => {
    const profile = normalizeUserProfile(rawMe);
    expect(profile).toMatchObject({
      fullName: "James Vand",
      nickName: "James",
      mobileNumber: "94756921275",
      status: "Active",
      cif: "8900098887",
      emailVerified: true,
      phoneVerified: false,
    });
    expect(profile.memberships[0]).toEqual({
      organisationId: "org-1",
      organisationName: "James Corp",
      roleName: "OrganisationOwner",
      organisationRole: "MERCHANT",
    });
  });

  it("NEVER exposes the membership token (security)", () => {
    const profile = normalizeUserProfile(rawMe);
    // The org-token must not survive normalization in any form.
    expect(JSON.stringify(profile)).not.toContain("SUPER-SECRET-ORG-TOKEN");
    expect(profile.memberships[0]).not.toHaveProperty("token");
  });

  it("derives fullName from first/last when absent, and is defensive about garbage", () => {
    const profile = normalizeUserProfile({ data: { firstName: "Ann", lastName: "Lee" } });
    expect(profile.fullName).toBe("Ann Lee");
    expect(profile.memberships).toEqual([]);
    expect(profile.emailVerified).toBe(false);
    expect(normalizeUserProfile(null).fullName).toBe("");
  });

  it("accepts a flat body (no `data` wrapper)", () => {
    const profile = normalizeUserProfile({ fullName: "Flat User", memberships: [] });
    expect(profile.fullName).toBe("Flat User");
  });
});

describe("fetchUserProfile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls users/me with auth headers and returns the normalized profile", async () => {
    upstreamApiClient.get.mockResolvedValue({ data: rawMe });
    const profile = await fetchUserProfile(session);
    expect(profile.fullName).toBe("James Vand");
    const [url, config] = upstreamApiClient.get.mock.calls[0];
    expect(url).toBe("https://api.example/membership-service/1.0.0/users/me");
    expect(config.headers).toHaveProperty("Authorization");
    expect(buildUpstreamAuthHeaders).toHaveBeenCalledWith(session);
  });
});
