import { describe, expect, it } from "vitest";

import { getClientIp, isSameOrigin } from "./request-security";

/**
 * Builds a minimal Request-like object. We use a fake `headers.get` (not a real
 * `Request`) because `Host` is a forbidden fetch header and can't be set on a
 * real Request — this tests the header logic directly and portably.
 */
function request(headers: Record<string, string>): Request {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
  } as unknown as Request;
}

describe("isSameOrigin", () => {
  it("allows a same-origin Origin", () => {
    expect(isSameOrigin(request({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(
      true,
    );
  });

  it("blocks a cross-origin Origin (incl. subdomain/port tricks)", () => {
    expect(isSameOrigin(request({ host: "localhost:3000", origin: "http://evil.com" }))).toBe(
      false,
    );
    expect(
      isSameOrigin(request({ host: "localhost:3000", origin: "http://localhost:3000.evil.com" })),
    ).toBe(false);
    expect(isSameOrigin(request({ host: "localhost:3000", origin: "http://localhost:3001" }))).toBe(
      false,
    );
  });

  it("falls back to Referer when Origin is absent", () => {
    expect(
      isSameOrigin(request({ host: "localhost:3000", referer: "http://localhost:3000/x" })),
    ).toBe(true);
    expect(isSameOrigin(request({ host: "localhost:3000", referer: "http://evil.com/x" }))).toBe(
      false,
    );
  });

  it("prefers Origin over Referer", () => {
    // Origin is cross-origin → blocked even though Referer is same-origin.
    expect(
      isSameOrigin(
        request({
          host: "localhost:3000",
          origin: "http://evil.com",
          referer: "http://localhost:3000/x",
        }),
      ),
    ).toBe(false);
  });

  it("allows when both Origin and Referer are absent (non-browser client)", () => {
    expect(isSameOrigin(request({ host: "localhost:3000" }))).toBe(true);
  });

  it("blocks when Host is missing or the Origin is unparseable", () => {
    expect(isSameOrigin(request({ origin: "http://localhost:3000" }))).toBe(false); // no Host
    expect(isSameOrigin(request({ host: "localhost:3000", origin: "not-a-url" }))).toBe(false);
  });
});

describe("getClientIp", () => {
  it("takes the first X-Forwarded-For entry", () => {
    expect(getClientIp(request({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
  });

  it("falls back to X-Real-IP then 'unknown'", () => {
    expect(getClientIp(request({ "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(getClientIp(request({}))).toBe("unknown");
  });
});
