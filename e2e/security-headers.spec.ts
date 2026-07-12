import { expect, test } from "@playwright/test";

/**
 * Baseline security posture check — runs on every browser/device project.
 * Complements the pentest agent checklist (.claude/agents/pentest.md).
 */
test("every response carries the mandatory security headers", async ({ request }) => {
  // Health endpoint: public, deterministic 200, no redirect.
  const response = await request.get("/api/health");
  const headers = response.headers();

  const csp = headers["content-security-policy"];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  // Strict CSP: script-src is nonce-based and must not allow inline scripts.
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toMatch(/script-src[^;]*'nonce-/);
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);

  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});
