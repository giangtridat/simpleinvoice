import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { logger } from "./logger";

describe("logger redaction", () => {
  let consoleInfoSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleInfoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleInfoSpy.mockRestore();
  });

  function lastLoggedEntry(): Record<string, unknown> {
    const rawEntry = consoleInfoSpy.mock.calls.at(-1)?.[0] as string;
    return JSON.parse(rawEntry);
  }

  it("redacts values under sensitive keys", () => {
    logger.info("login attempt", {
      username: "someone",
      password: "super-secret-value", // ALLOW_FAKE_SECRET — fixture for redaction test
      accessToken: "abc123",
    });

    const { context } = lastLoggedEntry() as { context: Record<string, unknown> };
    expect(context.username).toBe("someone");
    expect(context.password).toBe("[REDACTED]");
    expect(context.accessToken).toBe("[REDACTED]");
  });

  it("redacts JWT-shaped strings inside non-sensitive fields", () => {
    const fakeJwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl"; // ALLOW_FAKE_SECRET
    logger.info("upstream call failed", { detail: `header was ${fakeJwt}` });

    const { context } = lastLoggedEntry() as { context: { detail: string } };
    expect(context.detail).not.toContain(fakeJwt);
    expect(context.detail).toContain("[REDACTED]");
  });

  it("redacts a token interpolated into the free-text message", () => {
    const fakeJwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl"; // ALLOW_FAKE_SECRET
    logger.info(`token exchange failed: ${fakeJwt}`);

    const message = lastLoggedEntry().message as string;
    expect(message).not.toContain(fakeJwt);
    expect(message).toContain("[REDACTED]");
  });

  it("redacts a full 5-segment JWE, not just its first three parts", () => {
    const fakeJwe = "eyJhbGciOiJkaXIifQ.a.bb.ccc.dddd";
    logger.info(`session=${fakeJwe}`);

    const message = lastLoggedEntry().message as string;
    expect(message).toBe("session=[REDACTED]");
  });

  it("redacts PII (email and phone) in both message and context", () => {
    logger.info("contact jane@example.com / +6597594971", {
      email: "user@bank.io",
      note: "reach +6591234567",
    });

    const entry = lastLoggedEntry() as {
      message: string;
      context: { email: string; note: string };
    };
    expect(entry.message).not.toContain("jane@example.com");
    expect(entry.message).not.toContain("+6597594971");
    expect(entry.context.email).toBe("[REDACTED]");
    expect(entry.context.note).not.toContain("+6591234567");
  });

  it("tags audit events distinctly", () => {
    logger.audit("LOGIN_SUCCESS", { userName: "someone" });
    expect(lastLoggedEntry().message).toBe("[AUDIT] LOGIN_SUCCESS");
  });
});
