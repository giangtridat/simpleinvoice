# Memory: Authentication (Login / Session)

> One file per feature. Distilled knowledge for Claude's future tasks. No secrets.
> Update in place; delete what becomes wrong.

- **Status:** Implemented — login/logout/session + JWE session + rate limit + CSRF + **silent refresh-token renewal**. Real end-to-end login needs sandbox creds in `.env.local`.
- **Docs:** `docs/features/authentication.md`

## ⚠️ Token renewal (refresh token) — how expiry is handled now

- Login captures BOTH `access_token` and `refresh_token` (sandbox verified: password
  grant returns `refresh_token`; the refresh grant ROTATES it each call; `expires_in`
  is 3600 and there is NO `refresh_token_expires_in`). Both live in the JWE cookie,
  server-only. `SessionPayload.refreshToken`/`userId` are REQUIRED — old cookies
  without them fail `openSession` → forced re-login once (intended).
- ⚠️ **Session lifetime is DECOUPLED from the access token** (`SESSION_MAX_AGE_SECONDS`,
  ~8h sliding idle). The cookie `maxAge` AND the JWE `exp` use it — NOT the 1h
  `expires_in`. If they were tied to the access token, the cookie/JWE would die at
  the 1h expiry and the refresh token could NEVER renew a normally-expired token
  (the whole refresh flow would be dead code). `openSession` returns a session even
  when its `expiresAt` (access-token expiry) is in the past, so `callWithSession`
  can refresh. See [[lessons-learned]] L13.
- ⚠️ **Audit logs use `userId` + `organisationId` (non-PII), NEVER `userName`** — the
  redactor doesn't cover names or `+`-less phone numbers (the login username IS a
  bare phone, used as the name fallback). See [[lessons-learned]] L14.
- `refreshSession(session)` in `auth-service.ts` does `grant_type=refresh_token`,
  then re-fetches `/users/me` to also get a FRESH **org token** (it has its own
  expiry — refreshing only the access token is not enough). Returns null on any
  failure (never throws) so the caller clears the session.
- `libs/upstream-request.ts` `callWithSession(session, call)` wraps every
  authenticated data call: on upstream 401/403 → refresh → re-seal cookie
  (`setSession`) → retry ONCE; if refresh impossible or retry still 401 →
  `clearSession()` + rethrow → route maps to SESSION_EXPIRED → client redirects to
  `/login`. Invoice + profile routes both use it. See [[lessons-learned]] L9/L10.
- ⚠️ **Refresh is SINGLE-FLIGHT** (`refreshSessionOnce`, keyed by refresh token):
  concurrent 401s (2 tabs, rapid paging) share ONE exchange, else the rotating
  refresh token would race and log the user out. Per-process only (multi-instance
  would need a shared coordinator). See [[lessons-learned]] L11.

## Resolved in Phase 1 (how the traps were handled)

- ✅ Login-error trap: `login/route.ts` returns `INVALID_CREDENTIALS` explicitly in the catch (NOT via `toApiError`). Verified by test + curl.
- ✅ Upstream vs credential errors: `auth-service` throws `AuthError` (upstream 400/401/403) → 401 INVALID_CREDENTIALS, or `UpstreamUnavailableError` (5xx/network/missing env) → 503 UPSTREAM_UNAVAILABLE. Both generic (no enumeration).
- ✅ CSRF: `isSameOrigin` (request-security.ts) applied to POST login+logout → 403 on cross-origin. GET /session doesn't need it (safe method).
- ✅ Rate limit: per-IP (10/15min) + GLOBAL backstop (200/15min) so spoofing `X-Forwarded-For` (untrusted, leftmost) can't enable unlimited attempts; memory bounded (evict empty keys + cap). See [[lessons-learned]] L7.
- ✅ Session cookie maxAge derived from `expires_in` via `buildSessionCookieOptions`, clamped to 1h cap.
- ✅ Proxy VALIDATES the session (decrypts via `openSession`) — NOT existence-only. An expired/forged cookie → treated as unauthenticated AND cleared (`cookies.delete`), which fixes the `/login ↔ /invoices` redirect loop a stale cookie used to cause. `jose` runs in the Node proxy runtime (verified: a valid cookie renders /invoices).
- ✅ Landing page `src/app/invoices/page.tsx` exists (Phase-1 shell: header + user + Sign out + empty state; real list = Phase 2). Login/`/`/proxy all redirect here — it must always exist so login doesn't land on 404.
- ✅ Logout UX: `LogoutButton` (organism) in `DashboardLayout` → `POST /api/auth/logout` → `router.replace('/login')`. This is the only way back to /login once logged in.
- ✅ Multi-tab sync (BOTH directions): `SessionSync` organism, two variants:
  `protected` in `DashboardLayout` (logout elsewhere → this tab → /login) and
  `guest` in `AuthLayout`/`/login` (login elsewhere → this tab → /invoices). Uses a
  `localStorage` `storage` event (`AUTH_SYNC_STORAGE_KEY`, values `login`/`logout` +
  timestamp, NO token) for immediate sync + a `/api/auth/session` re-check on focus
  as fallback. Note: `storage` events fire only in OTHER tabs, so the acting tab
  redirects via its own router (LoginForm/LogoutButton), no double-trigger.
  ⚠️ **`SessionSync.go()` MUST hard-navigate (`window.location.assign`), NOT
  `router.replace`** — the cookie changed out-of-band in another tab and Next 16's
  Router Cache would serve a stale page (the recurring "other tab didn't update"
  bug). See [[lessons-learned]] L12. Not a token-leak fix — it's correct display/UX.

## ⚠️ TRAP — the landing page must exist

`APP_ROUTES.INVOICE_LIST` (`/invoices`) is the redirect target from `/`, the proxy
(valid session on /login), and login success. If that route doesn't exist, EVERY
logged-in user hits a 404 with no way back to /login. Keep a real page there.

## What it does

Server-side login against the 101 Digital identity server (WSO2), exchanging
username/password for an `access_token`, then fetching the user's `org_token`.
Both tokens are stored ONLY server-side inside a JWE-encrypted `si_session`
cookie. The browser never sees a token.

## Key files (implemented)

- `src/app/api/auth/{login,logout,session}/route.ts` — BFF endpoints
- `src/libs/session-crypto.ts` (pure JWE) + `session.ts` (cookie wiring, server-only)
- `src/libs/auth-service.ts` — token exchange + /users/me (server-only)
- `src/libs/upstream-client.ts` — server-only axios + ALL upstream env getters
  (base URLs + client id/secret), which throw `UpstreamUnavailableError` on a
  missing var (config problem → 503, NOT a credential failure — see [[lessons-learned]] L8)
- `src/libs/rate-limit.ts`, `request-security.ts` (CSRF + client IP)
- UI: `components/organisms/{login-form,logout-button}.tsx`,
  `templates/{auth-layout,dashboard-layout}.tsx`, `app/{login,invoices}/page.tsx`
- Navigation / breadcrumbs: `DashboardLayout` takes a `currentRoute` prop and
  builds the trail from `constants/navigation-constants.ts` `ROUTE_META`
  (route → `{label, parent}`) via `buildBreadcrumbs`. **To give a NEW page a
  breadcrumb: add one `ROUTE_META` entry (label + parent) and pass
  `currentRoute={APP_ROUTES.X}`** — no per-page trail wiring. `molecules/breadcrumbs.tsx`
  renders `nav>ol` with the last crumb `aria-current` and renders nothing for a
  single/home crumb. `BreadcrumbItem` type lives in navigation-constants (so the
  dependency runs components→constants, not the reverse).

## Upstream / API behavior & quirks

- Token exchange: `POST {AUTH_BASE_URL}/t/101digital.core/oauth2/token`,
  `application/x-www-form-urlencoded`, body: `client_id, client_secret,
grant_type=password, scope=openid, username, password`. Returns `access_token`
  (+ likely `expires_in`).
- Org token: `GET {API_BASE_URL}/membership-service/1.0.0/users/me` with
  `Authorization: Bearer <access_token>` → `org_token = memberships[0].token`,
  plus `organisationId`. `memberships` may be empty/multi — handle both.
- Cookie maxAge must come from `expires_in` via `buildSessionCookieOptions(expires_in)`
  (clamped to the 1h cap), NOT a hardcoded value.

## ⚠️ TRAP — login error message (do NOT get this wrong)

The generic normalizer `errorCodeForHttpStatus(401)` returns `UNAUTHENTICATED`
("Please sign in to continue."). WSO2 returns **401 on wrong password**. If the
login route pipes the upstream error straight through `toApiError`, the user sees
the wrong message.

- **Rule:** the login route MUST explicitly return `ERROR_CODES.INVALID_CREDENTIALS`
  ("Invalid username or password.") for a failed credential check — do NOT rely on
  `toApiError`/`errorCodeForHttpStatus` for the login failure path.
- Keep it generic either way: never reveal whether the username exists
  (security-checklist §7 — no user enumeration).

## Design rationale — why JWE-in-cookie (not signed JWT, not a session store)

- The cookie holds REAL credentials (`access_token`, `org_token`). A signed-only
  JWT/JWS leaves the payload readable to anyone who sees the raw cookie value
  (DevTools shows httpOnly cookie values; TLS-terminating proxies/logs may
  capture it). So we ENCRYPT it (JWE via `jose`, key `SESSION_SECRET`), not just
  sign it. `httpOnly` stops JS/XSS reads; JWE covers the rest (defense in depth).
- The "textbook best" alternative is a server-side session store (Redis/DB) with
  an opaque session id in the cookie → the cookie carries no secret, and sessions
  are instantly revocable. We deliberately stay STATELESS (no infra in this
  assessment), so JWE-in-cookie is the stateless way to keep tokens confidential.
- Trade-off to remember: if `SESSION_SECRET` leaks, ALL sessions become
  decryptable (a server-side store would not have this). Rotate `SESSION_SECRET`
  carefully; treat it as a top secret. The assessment does NOT require JWE (it
  only asks for httpOnly/Secure/SameSite cookies) — JWE is our value-add.

## Security constraints (from security-checklist)

- Token exchange server-side only; `client_secret` never reaches the browser.
- Session cookie: `httpOnly + Secure(prod) + SameSite=Lax`, JWE-encrypted with
  `SESSION_SECRET`. Never store tokens in localStorage/store/URL.
- Validate username/password on the SERVER (not only client form validation).
- Rate limit `/api/auth/login`; log login success/failure via `logger.audit`
  (never log the password or tokens — logger auto-redacts, but don't interpolate them).
- Logout must clear the cookie (maxAge=0) so the token can't be reused.

## CSRF — resolved (Phase 1) + future options

DONE: `SameSite=Lax` + a same-origin `Origin`/`Referer` check (`isSameOrigin`) on
every state-changing POST (login, logout) → 403 cross-origin. Apply the same to
`POST /api/invoices` in Phase 3.
Future hardening (optional): a double-submit CSRF token, `SameSite=Strict`, and the
`__Host-` cookie prefix (requires `Secure` always → HTTPS only, not local http dev).

## Gotchas / traps

- Session expiry (~1h): the access token is now renewed silently via the refresh
  token (see the token-renewal section above). Only when the refresh token itself
  is dead/rejected does the BFF return 401 → client redirects to `/login`.
- Shared sandbox: credentials are shared across candidates — treat as sensitive.

## Tests

- Unit (implemented): `session-crypto`, `rate-limit` (incl. global backstop + reset),
  `request-security` (isSameOrigin/getClientIp), `validation`, `auth-service`
  (AuthError vs UpstreamUnavailableError, missing base URL/creds → 503, membership
  shapes, expires_in default), `message-constants`, `cookie-constants`, `logger`, `LoginForm`.
- Route + proxy now tested: `proxy.test.ts` (public-path/segment, static-asset bypass,
  stale-cookie clear, valid-session pass, CSP nonce) and `app/api/auth/*/route.test.ts`
  (CSRF 403, rate-limit 429, INVALID_CREDENTIALS vs UPSTREAM_UNAVAILABLE, no-token responses).
- Remaining: E2E login flow = Phase 4.
