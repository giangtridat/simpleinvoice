# Memory: Authentication (Login / Session)

> One file per feature. Distilled knowledge for Claude's future tasks. No secrets.
> Update in place; delete what becomes wrong.

- **Status:** Implemented (Phase 1) — login/logout/session + JWE session + rate limit + CSRF. Real end-to-end login needs sandbox creds in `.env.local`.
- **Docs:** `docs/features/authentication.md`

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
  redirects via its own router (LoginForm/LogoutButton), no double-trigger. Not a
  token-leak fix — it's correct display/UX for a banking app.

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

- Session expiry (~1h, no refresh token in spec): expired session → BFF returns
  401 → client redirects to `/login`. Re-login is acceptable.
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
