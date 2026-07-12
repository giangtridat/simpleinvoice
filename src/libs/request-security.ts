/**
 * Request-level security helpers for BFF Route Handlers.
 */

/**
 * CSRF defense for state-changing requests: the browser always sends an `Origin`
 * on cross-origin POST/fetch, so we reject when it is present and does not match
 * our host. When absent, we fall back to `Referer`; when both are absent
 * (non-browser client), we allow — `SameSite=Lax` already blocks the cross-site
 * cookie case. Combined, this stops cross-site form/fetch attacks.
 */
export function isSameOrigin(request: Request): boolean {
  const host = request.headers.get("host");
  if (!host) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Best-effort client IP for the per-key rate-limit.
 *
 * SECURITY NOTE: `X-Forwarded-For` is client-controllable unless a trusted proxy
 * overwrites it, so it can be spoofed to rotate the rate-limit key. We therefore
 * do NOT rely on this alone — the GLOBAL backstop in rate-limit.ts caps total
 * attempts across all keys, so IP rotation cannot enable unlimited brute-force.
 * In production behind a known proxy, replace this with the proxy-verified IP.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
