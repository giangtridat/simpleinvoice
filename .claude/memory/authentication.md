# Memory: Authentication (Login / Session)

> One file per feature. Distilled knowledge for Claude's future tasks. No secrets.
> Update in place; delete what becomes wrong.

- **Status:** Planned (Phase 1) — not yet implemented
- **Docs:** `docs/features/authentication.md` (to be written when built)

## What it does

Server-side login against the 101 Digital identity server (WSO2), exchanging
username/password for an `access_token`, then fetching the user's `org_token`.
Both tokens are stored ONLY server-side inside a JWE-encrypted `si_session`
cookie. The browser never sees a token.

## Planned key files

- `src/app/api/auth/login/route.ts` — BFF login endpoint (POST)
- `src/app/api/auth/logout/route.ts` — clears the session cookie
- `src/app/api/auth/session/route.ts` — returns `{ user }` (no tokens)
- `src/libs/session.ts` — JWE encrypt/decrypt + get/set/clear cookie (`jose`)
- `src/libs/rate-limit.ts` — in-memory sliding window for login
- `src/libs/upstream-client.ts` — server-only axios to WSO2 + gateway (exists)
- `src/components/organisms/login-form.tsx`, `templates/auth-layout.tsx`, `app/login/page.tsx`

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

## CSRF decision (must resolve before shipping state-changing POSTs)

State-changing BFF endpoints (`POST /api/auth/login`, `POST /api/invoices`) need
CSRF defense beyond the cookie. Baseline is `SameSite=Lax` (blocks cross-site
cookie on POST/fetch), but for banking add at least ONE of:

- verify `Origin`/`Referer` is same-origin on every state-changing handler, and/or
- a CSRF token (double-submit) for the POST forms.
  Also consider `SameSite=Strict` for the session cookie and the `__Host-` cookie
  prefix (requires `Secure` always → only viable over HTTPS, not local http dev).
  Decide this in Phase 1; don't ship POST handlers without it.

## Gotchas / traps

- Session expiry (~1h, no refresh token in spec): expired session → BFF returns
  401 → client redirects to `/login`. Re-login is acceptable.
- Shared sandbox: credentials are shared across candidates — treat as sensitive.

## Tests (planned)

- Unit: session encrypt/decrypt round-trip, rate-limit window, login route
  (success sets cookie + returns no token; wrong password → INVALID_CREDENTIALS),
  LoginForm validation.
- E2E: full login flow across the browser/device matrix.
