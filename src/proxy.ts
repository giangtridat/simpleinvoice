/**
 * BFF proxy (Next.js 16 `proxy` file convention — the successor to `middleware`).
 *
 * Runs on the Node.js runtime before routes render. Responsibilities:
 *  1. Route protection: unauthenticated (or invalid-session) users are redirected
 *     to /login (or get 401 for /api routes); users with a VALID session are kept
 *     off /login.
 *  2. Clear a present-but-invalid session cookie so an expired/forged cookie can't
 *     trap the user in a /login ↔ /invoices redirect loop.
 *  3. Per-request nonce + strict Content-Security-Policy for document responses.
 *
 * The cookie is cryptographically VALIDATED here (decrypted), not just checked for
 * existence. Route handlers still re-read the session (defense in depth).
 */
import { NextResponse, type NextRequest } from "next/server";

import { APP_ROUTES, BFF_API_ROUTES } from "@/constants/app-constants";
import { SESSION_COOKIE_NAME } from "@/constants/cookie-constants";
import { HTTP_STATUS } from "@/constants/http-constants";
import { ERROR_CODES, getErrorMessage } from "@/constants/message-constants";
import { buildContentSecurityPolicy } from "@/libs/security-headers";
import { openSession } from "@/libs/session-crypto";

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

export async function proxy(request: NextRequest): Promise<NextResponse> {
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

  const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasValidSession = cookieValue ? (await openSession(cookieValue)) !== null : false;
  const hasStaleCookie = Boolean(cookieValue) && !hasValidSession;

  if (!hasValidSession && !isPublicPath(pathname)) {
    const response = isApiRoute
      ? NextResponse.json(
          {
            error: {
              code: ERROR_CODES.UNAUTHENTICATED,
              message: getErrorMessage(ERROR_CODES.UNAUTHENTICATED),
            },
          },
          { status: HTTP_STATUS.UNAUTHORIZED },
        )
      : NextResponse.redirect(new URL(APP_ROUTES.LOGIN, request.url));
    // Drop an expired/forged cookie so the browser stops presenting it.
    if (hasStaleCookie) response.cookies.delete(SESSION_COOKIE_NAME);
    return withCsp(response, csp);
  }

  if (hasValidSession && pathname === APP_ROUTES.LOGIN) {
    return withCsp(NextResponse.redirect(new URL(APP_ROUTES.INVOICE_LIST, request.url)), csp);
  }

  // A stale cookie on a public path (e.g. sitting on /login) is also cleared so a
  // fresh login starts clean.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (hasStaleCookie) response.cookies.delete(SESSION_COOKIE_NAME);
  return withCsp(response, csp);
}

export const config = {
  // Run on everything except Next internals and the favicon; static assets are
  // additionally short-circuited above.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
