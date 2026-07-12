// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { SessionPayload } from "@/shared/type";

import { openSession, sealSession } from "./session-crypto";

const VALID_SECRET = "test-session-secret-value-32chars-min"; // ALLOW_FAKE_SECRET

function makeSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    accessToken: "upstream-access-token", // ALLOW_FAKE_SECRET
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

  it("returns null for an expired token", async () => {
    const token = await sealSession(makeSession({ expiresAt: Math.floor(Date.now() / 1000) - 60 }));
    expect(await openSession(token)).toBeNull();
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
