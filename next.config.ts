import type { NextConfig } from "next";

/**
 * Static security headers applied to every response.
 *
 * The Content-Security-Policy is NOT here: it carries a per-request nonce and is
 * therefore set dynamically in `src/proxy.ts` (see security-headers.ts). Only
 * headers with a constant value belong in this list.
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  // Explicit even though the App Router defaults it on — surfaces unsafe
  // lifecycles/effects by double-invoking in development.
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
