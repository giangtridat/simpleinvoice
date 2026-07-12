import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "./security-headers";

describe("buildContentSecurityPolicy", () => {
  const NONCE = "dGVzdC1ub25jZQ==";

  it("uses nonce + strict-dynamic and no unsafe-inline for scripts in production", () => {
    const csp = buildContentSecurityPolicy(NONCE, false);
    expect(csp).toContain(`script-src 'self' 'nonce-${NONCE}' 'strict-dynamic'`);
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("relaxes to unsafe-eval (scripts) and unsafe-inline (styles) only in development", () => {
    const csp = buildContentSecurityPolicy(NONCE, true);
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("locks down framing and object/base-uri", () => {
    const csp = buildContentSecurityPolicy(NONCE, false);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
  });
});
