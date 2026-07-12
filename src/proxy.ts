/**
 * BFF proxy (Next.js 16 `proxy` file convention — the successor to `middleware`).
 *
 * Runs on the Node.js runtime before routes render. Two responsibilities:
 *  1. Route protection: unauthenticated users are redirected to /login (or get
 *     401 for /api routes); authenticated users are kept off /login.
 *  2. Per-request nonce + strict Content-Security-Policy for document responses.
 *
 * NOTE: this only checks that a session cookie EXISTS (a cheap gate). Each route
 * handler must still cryptographically verify/decrypt the session and re-check
 * authorization — never rely on the proxy alone (see security-checklist §3).
 */
import { NextResponse, type NextRequest } from "next/server";

import { APP_ROUTES, BFF_API_ROUTES } from "@/constants/app-constants";
import { SESSION_COOKIE_NAME } from "@/constants/cookie-constants";
import { ERROR_CODES, getErrorMessage } from "@/constants/message-constants";
import { buildContentSecurityPolicy } from "@/libs/security-headers";

/** Paths reachable without a session. Matched by exact segment (see isPublicPath). */
const PUBLIC_PATHS: string[] = [APP_ROUTES.LOGIN, BFF_API_ROUTES.LOGIN, BFF_API_ROUTES.HEALTH];

/** File extensions treated as public static assets. */
const STATIC_ASSET_PATTERN = /\.(?:svg|png|jpg|jpeg|webp|gif|ico|css|js|map|txt|woff2?|ttf|eot)$/i;

/**
 * True only for genuine public assets: a single root-level file (e.g. `/logo.svg`)
 * or anything under `/assets/`. A NESTED path that merely ends in an asset
 * extension (e.g. a future dynamic route `/invoices/report.js`) is NOT an asset
 * and must still pass the auth gate — otherwise the extension becomes an
 * auth-bypass for page routes.
 */
function isPublicStaticAsset(pathname: string): boolean {
  if (!STATIC_ASSET_PATTERN.test(pathname)) return false;
  const isSingleRootFile = pathname.split("/").filter(Boolean).length === 1;
  return isSingleRootFile || pathname.startsWith("/assets/");
}

/**
 * Segment-aware public-path check. `/login` and `/login/anything` are public,
 * but `/login-attacker` is NOT (plain startsWith would wrongly allow it).
 */
function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (publicPath) => pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  );
}

function withCsp(response: NextResponse, csp: string): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith("/api/");

  // Genuine public static assets bypass auth and CSP. Restricted to non-/api
  // paths AND to real asset locations (root file or /assets/), so neither an API
  // route (e.g. /api/invoices/export.png) nor a nested page route
  // (e.g. /invoices/report.js) can skip the auth gate via an asset extension.
  if (!isApiRoute && isPublicStaticAsset(pathname)) {
    return NextResponse.next();
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === "development");

  const hasSessionCookie = request.cookies.has(SESSION_COOKIE_NAME);

  if (!hasSessionCookie && !isPublicPath(pathname)) {
    if (isApiRoute) {
      return withCsp(
        NextResponse.json(
          {
            error: {
              code: ERROR_CODES.UNAUTHENTICATED,
              message: getErrorMessage(ERROR_CODES.UNAUTHENTICATED),
            },
          },
          { status: 401 },
        ),
        csp,
      );
    }
    return withCsp(NextResponse.redirect(new URL(APP_ROUTES.LOGIN, request.url)), csp);
  }

  if (hasSessionCookie && pathname === APP_ROUTES.LOGIN) {
    return withCsp(NextResponse.redirect(new URL(APP_ROUTES.INVOICE_LIST, request.url)), csp);
  }

  // Forward the nonce to the renderer via the request's CSP header so Next.js
  // applies it to framework/page scripts, and echo the CSP on the response.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  return withCsp(NextResponse.next({ request: { headers: requestHeaders } }), csp);
}

export const config = {
  // Run on everything except Next internals and the favicon; static assets are
  // additionally short-circuited above.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
