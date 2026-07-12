// @vitest-environment node
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SESSION_COOKIE_NAME } from "@/constants/cookie-constants";
import { sealSession } from "@/libs/session-crypto";
import type { SessionPayload } from "@/shared/type";

import { proxy } from "./proxy";

const TEST_SECRET = "proxy-test-session-secret-32chars-min"; // ALLOW_FAKE_SECRET

async function validCookie(): Promise<string> {
  const payload: SessionPayload = {
    accessToken: "a", // ALLOW_FAKE_SECRET
    userId: "u-1",
    refreshToken: "r", // ALLOW_FAKE_SECRET
    orgToken: "o", // ALLOW_FAKE_SECRET
    organisationId: "org-1",
    userName: "Tester",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
  };
  return sealSession(payload);
}

function build(path: string, cookie?: string): NextRequest {
  const headers = new Headers();
  if (cookie) headers.set("cookie", `${SESSION_COOKIE_NAME}=${cookie}`);
  return new NextRequest(new URL(`http://localhost:3000${path}`), { headers });
}

describe("proxy", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = TEST_SECRET;
  });
  afterAll(() => {
    delete process.env.SESSION_SECRET;
  });

  it("redirects an unauthenticated page request to /login", async () => {
    const res = await proxy(build("/invoices"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("401s an unauthenticated /api request (not a redirect)", async () => {
    const res = await proxy(build("/api/invoices"));
    expect(res.status).toBe(401);
  });

  it("clears a present-but-invalid cookie and redirects (breaks the loop)", async () => {
    const res = await proxy(build("/invoices", "garbage"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`${SESSION_COOKIE_NAME}=;`));
  });

  it("lets a valid session through and attaches a CSP nonce", async () => {
    const res = await proxy(build("/invoices", await validCookie()));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-security-policy")).toMatch(/script-src[^;]*'nonce-/);
  });

  it("redirects a valid session away from /login to /invoices", async () => {
    const res = await proxy(build("/login", await validCookie()));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/invoices");
  });

  it("treats /login as public but /login-attacker as protected (segment match)", async () => {
    expect((await proxy(build("/login"))).status).toBe(200); // public, renders
    const attacker = await proxy(build("/login-attacker"));
    expect(attacker.status).toBe(307);
    expect(attacker.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("bypasses a root static asset without auth", async () => {
    const res = await proxy(build("/logo.svg"));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("does NOT bypass a nested route ending in an asset extension", async () => {
    const res = await proxy(build("/invoices/report.js"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });
});
