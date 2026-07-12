# SimpleInvoice — Project Plan

> Requirements source: `docs/Assessment Project.docx` (v2.2.4) + Postman collection/environment
> (`docs/SimpleInvoice_101Digital.postman_collection.json`). This is the 101 Digital Web
> Engineer Assessment — build an invoicing web app to a banking security standard.

## 1. Goals & assessment criteria

The **SimpleInvoice** application has three core features:

1. **Login** — sign-in form, client-side validation, secure token storage.
2. **Invoice list** (landing page after login) — search, sort, filter, pagination.
3. **Create invoice** — single-line-item form, full validation, success confirmation.

Scoring criteria: packaging/delivery, complete functionality, architecture + documentation,
demo, code quality + testing, and **value-added contributions** (per the brief, security is
the biggest bonus — section 2.3).

## 2. Tech stack (finalized)

| Item            | Choice                                                           |
| --------------- | ---------------------------------------------------------------- |
| Framework       | Next.js **16** (App Router) + strict TypeScript                  |
| Styling         | Tailwind CSS v4, mobile-first responsive                         |
| HTTP            | axios (`src/libs/api-handler.ts`)                                |
| Server state    | @tanstack/react-query                                            |
| UI state        | zustand (never stores tokens)                                    |
| Date/time       | dayjs                                                            |
| Session crypto  | jose (JWE-encrypted session cookie)                              |
| Format          | Prettier + prettier-plugin-tailwindcss                           |
| Unit test       | Vitest + React Testing Library                                   |
| E2E             | Playwright — Chromium/Firefox/WebKit × desktop/iPad/iPhone/Pixel |
| Package manager | pnpm                                                             |

## 3. Architecture — BFF (Backend-for-Frontend)

```
Browser ──(httpOnly cookie, JWE)──▶ Next.js Route Handlers (/api/*) ──▶ 101 Digital APIs
   │                                        │
   │  sees only filtered JSON,             │  holds access_token + org_token,
   │  NEVER sees a token                   │  reads secrets from process.env
```

### Login flow

1. Browser POSTs `/api/auth/login` (username, password).
2. The route handler validates input → calls `POST {AUTH_BASE_URL}/t/101digital.core/oauth2/token`
   (grant_type=password, client_id/secret from env) → receives `access_token`.
3. Calls `GET {API_BASE_URL}/membership-service/1.0.0/users/me` → obtains
   `org_token = memberships[0].token` + `organisationId`.
4. Packs `{accessToken, orgToken, organisationId, userName, expiresAt}` into a
   JWE (jose, key `SESSION_SECRET`) → sets the `si_session` cookie
   (httpOnly, Secure, SameSite=Lax, maxAge = token expiry).
5. Response to the browser: only `{user: {name, organisationId}}` — no tokens.

### Invoice flow

- `GET /api/invoices?…` → handler decrypts the session → forwards to
  `GET {API_BASE_URL}/invoice-service/1.0.0/invoices` with headers
  `Authorization: Bearer` + `org-token`; whitelists query params
  (pageNum, pageSize, sortBy, ordering, status, keyword, fromDate, toDate).
- `POST /api/invoices` → validates the body server-side → forwards to
  `POST {API_BASE_URL}/invoice-service/1.0.0/invoices` with `Operation-Mode: SYNC`.

### Screens

| Route              | Content                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------- |
| `/login`           | LoginForm (organisms) on AuthLayout                                                     |
| `/invoices`        | Landing page after login — InvoiceTable + SearchBox + status filter + sort + Pagination |
| `/invoices/create` | InvoiceCreateForm (single line item), confirmation on success                           |

## 4. Security design (the assessment's main bonus)

- [x] Token exchange happens server-side only (route handler) — the client never sends/receives client_secret.
- [x] Secrets stay out of the bundle: no `NEXT_PUBLIC_*`; `.env.local` git-ignored; `.env.example` committed.
- [x] Session = JWE-**encrypted** (not signed-only JWT/JWS) inside an httpOnly/Secure/SameSite cookie — the cookie holds real tokens, so its payload must be unreadable, not merely tamper-proof.
- [x] BFF proxy: tokens never reach the browser.
- [x] Strict CSP: per-request nonce + `strict-dynamic`, no `unsafe-inline` for scripts
      (set dynamically in `src/proxy.ts`); static headers (HSTS, X-Frame-Options DENY,
      nosniff, Referrer-Policy, Permissions-Policy) in `next.config.ts`.
- [x] Proxy route protection (`src/proxy.ts`, Next 16 `proxy` convention).
- [x] Server-only enforcement of the upstream client via a `server-only` import
      (`src/libs/upstream-client.ts`) — build fails if pulled into the browser bundle.
- [x] Generic client-facing errors (`toApiError` maps by status; never forwards upstream text).
- [ ] Server-side validation on every endpoint (Phase 2–3).
- [ ] Rate limiting on `/api/auth/login` + audit logging via `logger.audit` (Phase 2).

## 5. Delivery roadmap

### Phase 0 — Foundation ✅ (done)

Scaffold Next 16 + deps; atomic-design directory structure; static security
headers + nonce-based strict CSP; proxy route protection; redacting logger;
browser/server split axios clients (server-only upstream client); `/api/health`
probe; env template; Vitest/Playwright config; Claude setup (hooks, agents,
checklist, lessons-learned).

### Phase 1 — Session & Auth (est. 1 session)

- `src/libs/session.ts`: encrypt/decrypt JWE, get/set/clear the session cookie.
- `src/libs/rate-limit.ts`: in-memory sliding window for login.
- Route handlers: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`.
- UI: atoms (Button, TextInput, Label, Alert) → molecules (FormField) →
  organisms (LoginForm) → templates (AuthLayout) → page `/login`.
- Client validation (required, min length) + server validation.
- Unit tests: session lib, validation, LoginForm; login via page-actions + react-query mutation.
- **Gate:** code-reviewer APPROVE + pentest token-exposure/authN items pass.

### Phase 2 — Invoice List (1–1.5 sessions)

- `GET /api/invoices` handler: parse + whitelist query, forward, map errors.
- page-actions `invoice-list-actions.ts` + `useInvoiceListQuery` (react-query, keepPreviousData).
- UI: InvoiceTable (organisms, responsive: table → cards on mobile),
  debounced SearchBox, StatusFilter, sort control, Pagination.
- URL state sync (searchParams) so filters are shareable/bookmarkable.
- Clear empty/loading/error states.
- Unit tests: query parser, table render, pagination logic.
- **Gate:** review + pentest input-attack items pass.

### Phase 3 — Create Invoice (1 session)

- `POST /api/invoices` handler + server-side schema validation
  (positive amounts, valid dates via dayjs, dueDate ≥ invoiceDate, email/phone format).
- InvoiceCreateForm: single line item (itemName, description, quantity, rate),
  customer + bank account details, auto-generated (unique) invoiceNumber,
  currency, invoiceDate/dueDate (dayjs), double-submit disabled.
- Success → confirmation toast/dialog → invalidate query → back to `/invoices`.
- Unit tests: payload builder, validation schema, form behavior.
- **Gate:** review + full pentest pass.

### Phase 4 — E2E, hardening & delivery (1 session)

- Playwright E2E: login flow, list + search/sort/filter/paginate, create invoice
  happy path + validation errors — across all 6 projects (3 engines × 3 form factors).
- Run the full pentest agent → fix findings.
- `pnpm audit`, quick Lighthouse/a11y pass.
- README: architecture, design decisions, run instructions, screenshots; update plan.md.
- Package for submission: clean repo, complete `.env.example`, no secrets in git history.

## 6. Testing strategy

- **Unit (Vitest + RTL):** libs (session, api-handler, logger redaction, validation,
  money/date helpers), hooks, page-actions, key organisms. Goal: cover every
  logic branch of auth + invoice payload/validation.
- **E2E (Playwright):** the three main flows across 6 browser/device configs. Login E2E
  uses sandbox credentials from env (never hardcoded).
- **Security tests:** pentest agent checklist (401 on missing/forged cookie, headers,
  tokens absent from response/bundle, rate limit 429, no error leakage).

## 7. Claude workflow (configured)

| Component           | File                                 | Role                                                   |
| ------------------- | ------------------------------------ | ------------------------------------------------------ |
| Project guide       | `CLAUDE.md`                          | Code conventions, security boundaries, workflow        |
| Security checklist  | `.claude/security-checklist.md`      | Cross-checked before/after EVERY task                  |
| Guard hook          | `.claude/hooks/security-guard.sh`    | PreToolUse: blocks reading secrets, dangerous commands |
| Secret scan         | `.claude/hooks/secret-scan.sh`       | Stop hook: scans for credentials before a turn ends    |
| Agent hermes        | `.claude/agents/hermes.md`           | Implements tasks to the banking standard               |
| Agent code-reviewer | `.claude/agents/code-reviewer.md`    | Independent review after each task                     |
| Agent pentest       | `.claude/agents/pentest.md`          | Local app penetration testing                          |
| Lessons learned     | `.claude/lessons-learned.md`         | Auto-captures repeated mistakes, loaded every session  |
| Feature memory      | `.claude/memory/<feature>.md`        | One file per feature — Claude's durable dev knowledge  |
| Feature docs        | `docs/features/<feature>.md`         | One file per feature — human-facing documentation      |
| Message registry    | `src/constants/message-constants.ts` | Central error codes + user-facing messages             |

## 8. Risks & assumptions

- **Sandbox credentials not yet provided** (the Postman environment is empty) — must be filled
  into `.env.local` before Phase 1 testing; if the sandbox is down, build a mock mode for the demo.
- **Shared sandbox:** invoice data is shared with other candidates — invoiceNumber
  must be generated uniquely (timestamp-based) to avoid collisions.
- **Token expiry (~1h):** the session cookie maxAge matches expiry; on expiry → 401 → redirect
  to login. No refresh token appears in the spec — re-login is treated as acceptable.
- **Actual response shape** of invoice-service may differ from the doc — Phase 2 begins by
  calling the real API and finalizing the types in `src/shared/type.ts`.
