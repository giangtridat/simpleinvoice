// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_MAX_AGE_SECONDS } from "@/constants/cookie-constants";

const cookieStore = { get: vi.fn(), set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("./session-crypto", () => ({
  sealSession: vi.fn(async () => "sealed-jwe-value"),
  openSession: vi.fn(async (token: string) => (token ? { userId: "u" } : null)),
}));

import { clearSession, getSession, setSession } from "./session";

const payload = {
  userId: "u",
  accessToken: "at", // ALLOW_FAKE_SECRET
  refreshToken: "rt", // ALLOW_FAKE_SECRET
  orgToken: "ot", // ALLOW_FAKE_SECRET
  organisationId: "org",
  userName: "U",
  expiresAt: 0,
} as never;

beforeEach(() => vi.clearAllMocks());

describe("session cookie layer", () => {
  it("setSession stores the sealed JWE with the SESSION lifetime (NOT the 1h access token)", async () => {
    await setSession(payload);
    const [name, value, options] = cookieStore.set.mock.calls[0];
    expect(name).toBe("si_session");
    expect(value).toBe("sealed-jwe-value");
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    // The regression guard for the silent-refresh fix: cookie outlives the token.
    expect(options.maxAge).toBe(SESSION_MAX_AGE_SECONDS);
    expect(options.maxAge).toBeGreaterThan(60 * 60);
  });

  it("clearSession expires the cookie (maxAge 0)", async () => {
    await clearSession();
    const [, value, options] = cookieStore.set.mock.calls[0];
    expect(value).toBe("");
    expect(options.maxAge).toBe(0);
  });

  it("getSession returns null when there is no cookie", async () => {
    cookieStore.get.mockReturnValue(undefined);
    expect(await getSession()).toBeNull();
  });

  it("getSession decrypts the cookie when present", async () => {
    cookieStore.get.mockReturnValue({ value: "sealed-jwe-value" });
    expect(await getSession()).toEqual({ userId: "u" });
  });
});
