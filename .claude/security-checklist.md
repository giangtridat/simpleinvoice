# Security Checklist — SimpleInvoice (banking-grade)

> **Mandatory:** re-read this checklist **before starting** and **before finishing**
> every task. Every item applies to code touching auth, tokens, APIs, form input,
> cookies, or logging. A task is only complete when every relevant item PASSES.

## 1. Secrets & configuration

- [ ] No hardcoded secrets/credentials/tokens in source, tests, docs, or commit messages.
- [ ] No `NEXT_PUBLIC_*` variable containing a secret/token/password/key.
- [ ] Every secret is read via `process.env` **in server-side code only** (route handlers, server libs).
- [ ] `.env.local` is never committed; `.env.example` is updated whenever a new variable is added.

## 2. Tokens & session

- [ ] `access_token` / `org_token` **never** appear in the browser: not in response bodies, not in readable cookies, not in any Zustand/Redux store, not in URLs.
- [ ] Session cookie: `httpOnly` + `Secure` (prod) + `SameSite=Lax` + JWE-encrypted with `SESSION_SECRET`.
- [ ] Token exchange (`POST /oauth2/token`) runs only inside a server-side route handler.
- [ ] Logout clears the session cookie (maxAge=0); no path to reuse the token remains.
- [ ] Expired session → BFF returns 401 → client redirects to /login (no silent failure).

## 3. BFF boundary

- [ ] The browser calls **only** this app's `/api/*` endpoints (verify: no `101digital.io` URL appears in the client bundle).
- [ ] Every route handler authenticates the session **before** calling upstream.
- [ ] Upstream errors never leak verbatim to the client (map through `toApiError`; never forward stack traces/headers).

## 4. Input validation

- [ ] Every input is validated **on the server** (not only via client-side form validation).
- [ ] Invoice list query params (pageNum, pageSize, sortBy, ordering, status, keyword) are whitelisted/parsed — never concatenate raw strings into the upstream URL.
- [ ] Amounts/quantity/rate: verified as positive numbers within sensible bounds; dates validated with dayjs.
- [ ] Never render HTML from user data (no `dangerouslySetInnerHTML`).

## 5. Headers & transport

- [ ] Security headers remain intact in `next.config.ts` (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy).
- [ ] CSP is never loosened (`unsafe-eval`, wildcard origins) when adding a library.
- [ ] Every upstream URL is HTTPS.

## 6. Logging & audit

- [ ] All logging goes through `src/libs/logger.ts` (auto-redacting) — no direct `console.log` in app code.
- [ ] Never log: passwords, tokens, Authorization/org-token headers, auth endpoint bodies, or customer PII (email, phone) at info level.
- [ ] Login success/failure, invoice creation, rate-limit hits → recorded via `logger.audit`.

## 7. Anti-abuse

- [ ] `/api/auth/login` is rate limited.
- [ ] State-changing POST endpoints have CSRF defense (same-origin `Origin`/`Referer` check and/or CSRF token), not `SameSite=Lax` alone. See `.claude/memory/authentication.md`.
- [ ] Login error messages are generic ("Invalid credentials") — never reveal whether a user exists.
- [ ] Every error code and error/validation/success message (API-surfaced copy) comes from `src/constants/message-constants.ts`; messages leak no upstream/internal detail (static UI labels may be inline).

## 8. Dependencies

- [ ] Only add well-known, actively maintained libraries; run `pnpm audit` after adding a dependency.
- [ ] Never copy code from unverified sources into auth/session files.

## 9. Source control

- [ ] No `git commit` / `git push` was run without the developer explicitly requesting it — the developer reviews all changes before committing.
