# Feature: Authentication (Login / Session)

- **Status:** Done (Phase 1) + silent refresh-token renewal
- **Routes / screens:** `/login` (page) · `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/session`
- **Memory:** `.claude/memory/authentication.md`

## Overview

Server-side login against the 101 Digital identity server (WSO2). The browser
submits credentials to our own BFF; the server performs the OAuth2 token
exchange, fetches the org token, and stores both tokens in an encrypted (JWE),
httpOnly `si_session` cookie. The browser only ever learns `{ user }` — never a
token.

## User flow

1. User opens `/login` and submits username + password.
2. Client-side validation (UX) runs; then the form POSTs `/api/auth/login`.
3. On success the server sets the session cookie and the client redirects to
   `/invoices` (the invoice list — the landing screen).
4. On failure the user sees a generic "Invalid username or password." (bad
   credentials) or "service unavailable" (upstream/config problem).
5. **Sign out:** the `/invoices` header has a Sign out button → `POST /api/auth/logout`
   (clears the cookie) → back to `/login`.

The proxy validates the session cookie on every request and clears an
expired/forged one, so a stale cookie can never trap the user in a redirect loop.

## Session lifecycle & timeout (how long a login lasts)

- **Idle timeout ≈ 8 hours, sliding.** The session cookie (`si_session`) and its
  JWE `exp` both live `SESSION_MAX_AGE_SECONDS = 8h` (`constants/cookie-constants.ts`).
  The window is **reset on login and on every silent refresh**, so it behaves as a
  sliding idle timeout: 8h of inactivity ends the session. The upstream refresh
  token's own lifetime is the ultimate cap — when it dies, the next refresh fails
  and the user re-logs in.
- **Access token = 1h, renewed silently.** The 8h session lifetime is DECOUPLED
  from the upstream access token (~1h). When an authenticated call returns 401
  (access token expired), `callWithSession` renews it with the refresh token,
  re-seals the cookie (resetting the 8h window), and retries once — no re-login.
- **A left-open / hung tab does NOT log out on a client timer.** There is no
  proactive idle-logout timer in the browser; expiry is detected on the **next
  request or navigation**: `getSession` finds the JWE expired → returns null → the
  proxy redirects to `/login`, and the login page shows *"Your session has expired.
  Please sign in again."* (`SESSION_EXPIRED`). Multi-tab sync (below) also bounces
  an open protected tab to `/login` on focus once the session is gone.
- **Survives a browser restart within the window.** The cookie is persistent
  (`maxAge`), not a session-only cookie, so closing and reopening the browser
  within 8h keeps the user logged in.
- **Tuning:** 8h is a sensible default for this assessment; a bank would tune it
  (shorter = more secure) and likely add an ABSOLUTE cap on top of the sliding
  idle timeout. Change `SESSION_MAX_AGE_SECONDS` in one place.

**Multi-tab sync:** `SessionSync` keeps tabs consistent in BOTH directions via a
`localStorage` `storage` event + a `/api/auth/session` re-check on focus (broadcast
carries no token):

- `variant="protected"` (in `DashboardLayout`): a **logout** in another tab → this
  tab redirects to `/login`; also on focus if the session is gone/expired.
- `variant="guest"` (in `AuthLayout`, i.e. `/login`): a **login** in another tab →
  this tab redirects to `/invoices`; also on focus if a session now exists.

## Architecture

- **BFF endpoints:**
  - `POST /api/auth/login` — CSRF check → rate limit → validate → `authenticate()` → set session cookie → return `{ user }`.
  - `POST /api/auth/logout` — CSRF check → clear cookie → `{ message }`.
  - `GET /api/auth/session` — return `{ user }` or 401 (+ clear cookie) if the session is missing/invalid.
- **Upstream (server-only, `auth-service.ts`):**
  - `POST {AUTH_BASE_URL}/t/101digital.core/oauth2/token` (password grant) → `access_token`, `refresh_token` (+ `expires_in`).
  - `GET {API_BASE_URL}/membership-service/1.0.0/users/me` (Bearer) → `org_token = memberships[0].token`, `organisationId`.
- **Silent token renewal:** when an authenticated data call comes back 401 (access
  token expired), `callWithSession` (`libs/upstream-request.ts`) runs a
  `grant_type=refresh_token` exchange via `refreshSession`, re-fetches a fresh org
  token, re-seals the cookie, and retries the call once — so a 1-hour access-token
  lifetime doesn't force a re-login. Only when the refresh token itself is rejected
  does the user get bounced to `/login`. The refresh token is rotated by the
  upstream on every exchange and re-persisted each time.
- **Session (`session.ts` + `session-crypto.ts`):** JWE seal/open with `jose`
  (dir + A256GCM, key = sha256(SESSION_SECRET)); cookie httpOnly + Secure(prod) +
  SameSite=Lax. The cookie `maxAge` and JWE `exp` are the fixed 8h **session**
  lifetime (`SESSION_MAX_AGE_SECONDS`), decoupled from the access token's
  `expires_in` — see "Session lifecycle & timeout" above. `openSession` returns
  null once the JWE is expired/tampered/malformed. A cookie-size guard warns if the
  sealed value nears the browser's ~4 KB limit.
- **Data flow:** browser → `/api/auth/*` → upstream; tokens stay server-side.

## Validation & errors

- **Client:** `validateLoginInput` (required fields, min password length) — UX only.
- **Server:** the same `validateLoginInput` runs in the route (the real gate);
  malformed JSON → 400, never 500.
- **Error codes** (from `src/constants/message-constants.ts`):
  `VALIDATION_FAILED` (400) · `INVALID_CREDENTIALS` (401, bad password — note the
  trap: NOT the generic 401→UNAUTHENTICATED mapping) · `RATE_LIMITED` (429) ·
  `FORBIDDEN` (403, CSRF) · `UPSTREAM_UNAVAILABLE` (503) · `SESSION_EXPIRED` (401).

## Security notes

- Tokens never reach the browser (BFF + `server-only` enforcement). Responses
  carry only `{ user }` / `{ message }`.
- Session cookie is JWE-encrypted and httpOnly; a forged/expired cookie yields
  401 + cookie clear, never a 500 or a decrypted value.
- CSRF: same-origin (`Origin`/`Referer`) required on state-changing POSTs.
- Rate limiting: per-IP + global backstop (X-Forwarded-For is untrusted).
- Generic errors — no user enumeration. Logs go through the redacting `logger`
  (`logger.audit` for LOGIN_SUCCESS/FAILURE/RATE_LIMITED/UPSTREAM_ERROR/LOGOUT).

## How to test

- **Unit:** `session-crypto.test.ts` (JWE round-trip/tamper/expiry), `rate-limit.test.ts`
  (per-key + global backstop), `validation.test.ts`, `auth-service.test.ts`
  (401→AuthError vs 5xx/config→UpstreamUnavailableError), `login-form.test.tsx`.
- **Manual:** `pnpm dev`, then:
  - `GET /login` → form renders.
  - `POST /api/auth/login` empty body (same-origin) → 400 with field errors.
  - cross-origin `Origin` → 403.
  - > 10 rapid attempts from one IP → 429 with `Retry-After`.
  - `GET /api/auth/session` with no/forged cookie → 401.
- **Real login** needs valid sandbox credentials in `.env.local` (CLIENT_ID/SECRET/username/password).
