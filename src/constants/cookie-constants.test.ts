import { describe, expect, it } from "vitest";

import { buildSessionCookieOptions, SESSION_FALLBACK_MAX_AGE_SECONDS } from "./cookie-constants";

describe("buildSessionCookieOptions", () => {
  it("always sets httpOnly and SameSite=Lax", () => {
    const options = buildSessionCookieOptions(1800);
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
  });

  it("uses the token lifetime when it is shorter than the cap", () => {
    expect(buildSessionCookieOptions(1800).maxAge).toBe(1800);
  });

  it("clamps a longer-than-cap token lifetime to the fallback cap", () => {
    expect(buildSessionCookieOptions(999_999).maxAge).toBe(SESSION_FALLBACK_MAX_AGE_SECONDS);
  });

  it("falls back to the cap when the lifetime is missing or invalid", () => {
    expect(buildSessionCookieOptions().maxAge).toBe(SESSION_FALLBACK_MAX_AGE_SECONDS);
    expect(buildSessionCookieOptions(0).maxAge).toBe(SESSION_FALLBACK_MAX_AGE_SECONDS);
    expect(buildSessionCookieOptions(-5).maxAge).toBe(SESSION_FALLBACK_MAX_AGE_SECONDS);
  });
});
