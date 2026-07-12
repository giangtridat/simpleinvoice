import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticate, setSession, audit, FakeAuthError, FakeUpstreamUnavailableError } = vi.hoisted(
  () => ({
    authenticate: vi.fn(),
    setSession: vi.fn(),
    audit: vi.fn(),
    FakeAuthError: class extends Error {},
    FakeUpstreamUnavailableError: class extends Error {},
  }),
);

vi.mock("@/libs/auth-service", () => ({
  authenticate,
  AuthError: FakeAuthError,
  UpstreamUnavailableError: FakeUpstreamUnavailableError,
}));
vi.mock("@/libs/session", () => ({ setSession }));
vi.mock("@/libs/logger", () => ({ logger: { audit } }));

import { resetAllRateLimits } from "@/libs/rate-limit";

import { POST } from "./route";

/** Fake Request: `Host` is a forbidden fetch header, so we control headers directly. */
function req(options: {
  origin?: string;
  host?: string;
  body?: unknown;
  badJson?: boolean;
}): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (options.origin) headers.origin = options.origin;
  if (options.host) headers.host = options.host;
  return {
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => {
      if (options.badJson) throw new SyntaxError("bad json");
      return options.body;
    },
  } as unknown as Request;
}

const sameOrigin = { origin: "http://localhost:3000", host: "localhost:3000" };
const creds = { username: "u", password: "secret1" }; // ALLOW_FAKE_SECRET

async function bodyOf(res: Response) {
  return res.json() as Promise<{ error?: { code: string }; user?: unknown; fields?: unknown }>;
}

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAllRateLimits();
  });

  it("rejects a cross-origin request with 403 (CSRF)", async () => {
    const res = await POST(req({ origin: "http://evil.com", host: "localhost:3000", body: {} }));
    expect(res.status).toBe(403);
    expect((await bodyOf(res)).error?.code).toBe("FORBIDDEN");
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("returns 400 with field errors for an empty body", async () => {
    const res = await POST(req({ ...sameOrigin, body: {} }));
    expect(res.status).toBe(400);
    const body = await bodyOf(res);
    expect(body.error?.code).toBe("VALIDATION_FAILED");
    expect(body.fields).toBeDefined();
  });

  it("returns 400 (not 500) for malformed JSON", async () => {
    const res = await POST(req({ ...sameOrigin, badJson: true }));
    expect(res.status).toBe(400);
  });

  it("returns 401 INVALID_CREDENTIALS on a bad credential (NOT UNAUTHENTICATED)", async () => {
    authenticate.mockRejectedValue(new FakeAuthError("rejected"));
    const res = await POST(req({ ...sameOrigin, body: creds }));
    expect(res.status).toBe(401);
    expect((await bodyOf(res)).error?.code).toBe("INVALID_CREDENTIALS");
  });

  it("returns 503 when the upstream/config is unavailable", async () => {
    authenticate.mockRejectedValue(new FakeUpstreamUnavailableError("down"));
    const res = await POST(req({ ...sameOrigin, body: creds }));
    expect(res.status).toBe(503);
    expect((await bodyOf(res)).error?.code).toBe("UPSTREAM_UNAVAILABLE");
  });

  it("sets the session and returns only { user } (no token) on success", async () => {
    authenticate.mockResolvedValue({
      userId: "user-uuid-1",
      accessToken: "SECRET-ACCESS-TOKEN", // ALLOW_FAKE_SECRET
      refreshToken: "SECRET-REFRESH-TOKEN", // ALLOW_FAKE_SECRET
      orgToken: "SECRET-ORG-TOKEN", // ALLOW_FAKE_SECRET
      organisationId: "org-1",
      userName: "Jane",
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });
    const res = await POST(req({ ...sameOrigin, body: creds }));
    expect(res.status).toBe(200);
    expect(setSession).toHaveBeenCalledOnce();
    // PII response (user name) must never be cached (banking hardening).
    expect(res.headers.get("cache-control")).toContain("no-store");
    const raw = JSON.stringify(await bodyOf(res));
    expect(raw).toContain("Jane");
    expect(raw).not.toContain("SECRET-ACCESS-TOKEN");
    expect(raw).not.toContain("SECRET-ORG-TOKEN");
  });

  it("audits LOGIN_SUCCESS with the non-PII user id + org id — NEVER the name/phone", async () => {
    authenticate.mockResolvedValue({
      userId: "user-uuid-1",
      accessToken: "AT", // ALLOW_FAKE_SECRET
      refreshToken: "RT", // ALLOW_FAKE_SECRET
      orgToken: "OT", // ALLOW_FAKE_SECRET
      organisationId: "org-1",
      userName: "Jane Vand",
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });
    await POST(req({ ...sameOrigin, body: creds }));

    const successCall = audit.mock.calls.find(([event]) => event === "LOGIN_SUCCESS");
    expect(successCall).toBeDefined();
    const context = successCall?.[1] ?? {};
    expect(context).toMatchObject({ userId: "user-uuid-1", organisationId: "org-1" });
    // The person's name must not be in the audit context (PII — checklist §6).
    expect(JSON.stringify(context)).not.toContain("Jane");
  });

  it("rate-limits after the per-IP limit with a Retry-After header", async () => {
    authenticate.mockRejectedValue(new FakeAuthError("nope"));
    let last: Response | undefined;
    for (let i = 0; i < 11; i += 1) last = await POST(req({ ...sameOrigin, body: creds }));
    expect(last?.status).toBe(429);
    expect(last?.headers.get("Retry-After")).toBeTruthy();
  });
});
