import { beforeEach, describe, expect, it, vi } from "vitest";

const { clearSession } = vi.hoisted(() => ({ clearSession: vi.fn() }));
vi.mock("@/libs/session", () => ({ clearSession }));

import { POST } from "./route";

function req(origin?: string): Request {
  const headers: Record<string, string> = { host: "localhost:3000" };
  if (origin) headers.origin = origin;
  return {
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  } as unknown as Request;
}

describe("POST /api/auth/logout", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a cross-origin request with 403 and does not clear the session", async () => {
    const res = await POST(req("http://evil.com"));
    expect(res.status).toBe(403);
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("clears the session and returns a message on a same-origin request", async () => {
    const res = await POST(req("http://localhost:3000"));
    expect(res.status).toBe(200);
    expect(clearSession).toHaveBeenCalledOnce();
    expect(JSON.stringify(await res.json())).toContain("signed out");
  });
});
