import { describe, expect, it } from "vitest";

import { buildSessionCookieOptions, SESSION_MAX_AGE_SECONDS } from "./cookie-constants";

describe("buildSessionCookieOptions", () => {
  it("always sets httpOnly, SameSite=Lax and path /", () => {
    const options = buildSessionCookieOptions();
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
  });

  it("defaults maxAge to the session lifetime, which OUTLIVES the 1h access token", () => {
    expect(buildSessionCookieOptions().maxAge).toBe(SESSION_MAX_AGE_SECONDS);
    // The whole point of the refresh flow: the cookie must survive past the
    // access token's expiry so the refresh token can renew it.
    expect(SESSION_MAX_AGE_SECONDS).toBeGreaterThan(60 * 60);
  });

  it("uses an explicit maxAge when given (e.g. 0 to clear the cookie)", () => {
    expect(buildSessionCookieOptions(0).maxAge).toBe(0);
    expect(buildSessionCookieOptions(1800).maxAge).toBe(1800);
  });
});
