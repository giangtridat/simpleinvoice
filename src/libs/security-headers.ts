/**
 * Content-Security-Policy builder for the nonce-based strict CSP.
 *
 * `script-src` uses a per-request nonce + `strict-dynamic` (no `unsafe-inline`),
 * which is the meaningful XSS defense: an injected inline `<script>` without the
 * unguessable nonce will not execute. In development React needs `unsafe-eval`
 * (it uses eval to rebuild server error stacks) and inline styles, so those are
 * enabled only when NODE_ENV === "development".
 *
 * The static headers (HSTS, X-Frame-Options, etc.) live in next.config.ts; only
 * the CSP is dynamic because the nonce changes every request.
 */
export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
