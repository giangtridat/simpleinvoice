// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { SESSION_MAX_AGE_SECONDS } from "@/constants/cookie-constants";
import type { SessionPayload } from "@/shared/type";

import { openSession, sealSession } from "./session-crypto";

const VALID_SECRET = "test-session-secret-value-32chars-min"; // ALLOW_FAKE_SECRET

function makeSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    userId: "user-abc",
    accessToken: "upstream-access-token", // ALLOW_FAKE_SECRET
    refreshToken: "upstream-refresh-token", // ALLOW_FAKE_SECRET
    orgToken: "upstream-org-token", // ALLOW_FAKE_SECRET
    organisationId: "org-123",
    userName: "Jane Doe",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
}

describe("session-crypto", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = VALID_SECRET;
  });
  afterAll(() => {
    delete process.env.SESSION_SECRET;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("round-trips a session through seal → open", async () => {
    const session = makeSession();
    const token = await sealSession(session);
    expect(token).not.toContain(session.accessToken); // encrypted, not readable
    expect(await openSession(token)).toEqual(session);
  });

  it("returns null for a tampered token", async () => {
    const token = await sealSession(makeSession());
    const tampered = `${token.slice(0, -3)}AAA`;
    expect(await openSession(tampered)).toBeNull();
  });

  it("returns null once the SESSION lifetime (JWE exp) has passed", async () => {
    vi.useFakeTimers();
    const token = await sealSession(makeSession());
    vi.advanceTimersByTime((SESSION_MAX_AGE_SECONDS + 60) * 1000);
    expect(await openSession(token)).toBeNull();
  });

  it("KEEPS the session valid after the ACCESS token expires (so refresh can renew it)", async () => {
    // The access token's expiresAt is in the past, but the session/JWE lifetime is
    // decoupled and still valid — openSession must return the session so
    // callWithSession gets a chance to refresh. (Regression guard for the silent-
    // refresh fix: cookie/JWE must NOT die with the access token.)
    const token = await sealSession(makeSession({ expiresAt: Math.floor(Date.now() / 1000) - 60 }));
    const opened = await openSession(token);
    expect(opened).not.toBeNull();
    expect(opened?.expiresAt).toBeLessThan(Math.floor(Date.now() / 1000));
  });

  it("returns null when opened with a different secret", async () => {
    const token = await sealSession(makeSession());
    process.env.SESSION_SECRET = "a-completely-different-secret-value"; // ALLOW_FAKE_SECRET
    const result = await openSession(token);
    process.env.SESSION_SECRET = VALID_SECRET;
    expect(result).toBeNull();
  });

  it("returns null for a non-token string", async () => {
    expect(await openSession("not-a-jwe")).toBeNull();
  });
});
