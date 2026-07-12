# SimpleInvoice — Project Plan

> Requirements source: `../docs/Assessment Project.docx` (v2.2.4) + Postman collection/environment
> (`../docs/SimpleInvoice_101Digital.postman_collection.json`, in the parent folder — not inside
> this repo). This is the 101 Digital Web Engineer Assessment — build an invoicing web app to a
> banking security standard.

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
- [x] Rate limiting on `/api/auth/login` (per-IP + global backstop) + audit logging via `logger.audit` (Phase 1).
- [x] CSRF same-origin check on state-changing POSTs (login/logout).
- [ ] Server-side validation on every endpoint — done for auth (Phase 1); invoices in Phase 2–3.

## 5. Delivery roadmap

### Phase 0 — Foundation ✅ (done)

Scaffold Next 16 + deps; atomic-design directory structure; static security
headers + nonce-based strict CSP; proxy route protection; redacting logger;
browser/server split axios clients (server-only upstream client); `/api/health`
probe; env template; Vitest/Playwright config; Claude setup (hooks, agents,
checklist, lessons-learned).

### Phase 1 — Session & Auth ✅ (done)

- `src/libs/session-crypto.ts` + `session.ts`: JWE encrypt/decrypt (jose) + cookie wiring.
- `src/libs/rate-limit.ts`: sliding window, per-IP + global backstop, memory-bounded.
- `src/libs/auth-service.ts` (server-only): token exchange + `/users/me`; distinguishes
  bad-credential (AuthError→401) from upstream/config error (UpstreamUnavailableError→503).
- `src/libs/request-security.ts`: same-origin CSRF check + client IP.
- Route handlers: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`.
- UI: atoms (Button, TextInput, Label, Alert) → molecule (FormField) →
  organism (LoginForm) → template (AuthLayout) → page `/login`; react-query provider.
- Client + server validation (shared `validateLoginInput`).
- Unit tests (75 total): session crypto, rate-limit, request-security, validation, auth-service,
  message registry, LoginForm, SessionSync, **the proxy gate, and all three route handlers**.
- **Gate:** code-reviewer APPROVE (after fixing 2 MAJOR rate-limit findings) + pentest SAFE TO SHIP.

### Phase 2 — Invoice List ✅ (done)

- `GET /api/invoices` handler: `getSession` (defense in depth) → whitelist query
  (`parseInvoiceListQuery`) → `invoice-service.fetchInvoices` → normalized JSON;
  errors mapped via `bff-error` (upstream 401/403 → SESSION_EXPIRED, 5xx → 503).
- `libs/services/invoice-service.ts` (server-only) with defensive `normalizeInvoiceList`.
- page-actions `invoice-list-actions.ts`: `invoiceKeys` factory + `useInvoiceListQuery`
  (react-query, `keepPreviousData`).
- UI: `InvoiceListView` (URL-state orchestrator) + `InvoiceTable` (table desktop /
  cards mobile) + debounced `SearchBox` + status/sort `Select`s + `Pagination`;
  `helpers/format.ts` (dayjs + Intl). Loading/error/empty/data states.
- URL state sync (searchParams) — shareable/bookmarkable.
- Unit tests: query whitelist/clamp, service normalization, route handler, format, list-view states.
- **Gate:** independent review + pentest (input-attack / whitelisting).
- ⚠️ Confirm the real invoice-service list-response shape and adjust `normalizeInvoiceList`.

### Phase 3 — Create Invoice ✅ (done)

- `POST /api/invoices` handler + server-side schema validation
  (positive amounts, valid dates via dayjs, dueDate ≥ invoiceDate, email/phone format).
- InvoiceCreateForm: single line item (itemName, description, quantity, rate),
  customer + bank account details, auto-generated (unique) invoiceNumber,
  currency, invoiceDate/dueDate (dayjs), double-submit disabled.
- Success → confirmation toast/dialog → invalidate query → back to `/invoices`.
- Unit tests: payload builder, validation schema, form behavior.
- **Gate:** review + full pentest pass.

### Phase 4 — E2E, hardening & delivery ✅ (done)

- ✅ Playwright E2E across **all 6 projects GREEN** (Chromium/Firefox/WebKit ×
  desktop/tablet/mobile) — **109 passed, 0 failed, 6 documented engine-skips**.
  Run against a **production build over HTTPS** (`e2e/https-server.mjs`) so WebKit/
  mobile hydrate fully and the `Secure` session cookie flows on every engine.
  Specs: `auth.spec.ts` (unauth redirects, client validation, invalid-creds),
  `invoice-list.spec.ts` (status/keyword/sort/clear/reload/whitelist/pagination),
  `invoice-create.spec.ts` (empty-submit + email + rate validation, sort-code
  auto-format) + the full **login→create journey**, `session.spec.ts`
  (**session-lost→/login, cross-tab logout sync**), `security-headers.spec.ts`.
  Authenticated specs **gated on `SANDBOX_USERNAME`/`SANDBOX_PASSWORD`** (env, never
  hardcoded) and reuse a **login-once `storageState`**. Engine skips (documented):
  Firefox reload-nav-type, WebKit cross-page storage events, mobile column-sort.
- ✅ Mid-session token-expiry chain integration-tested end-to-end
  (`upstream-request.integration.test.ts`: 401→refresh→re-seal→retry; refresh-dead
  →clear→SESSION_EXPIRED; single-flight) — not just the missing-cookie path.
- ✅ `pnpm audit` → **no known vulnerabilities**. Secret scan clean.
- ✅ Independent multi-agent review + pentest passes (see `.claude/lessons-learned.md`
  L1–L21). a11y built in: aria-required/invalid/describedby, label association,
  `role="alert"` summaries, focus-first-invalid, keyboard-operable controls.
- ✅ README expanded (features, BFF architecture, security highlights, testing,
  design decisions); plan.md updated.
- ✅ Delivery: complete `.env.example` (incl. `SANDBOX_USERNAME`/`SANDBOX_PASSWORD`
  consumed by the authenticated E2E), no hardcoded secrets (guard hook + Stop-hook
  scan), README highlights `docs/TECHNICAL.md`, per-feature docs under `docs/`.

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

## 9. Scalability roadmap (apply as the app grows — NOT before it's needed)

The Phase 0/1 foundation scales well (BFF two-client boundary, stateless JWE session,
domain-grouped constants, structured logger). The remaining scale work is
duplication-removal that should land _when the second invoice endpoint/feature appears_,
not speculatively now:

- **Route-handler composition** — a thin `defineRoute`/`withCsrf`/`withRateLimit`/`withValidation`
  wrapper so every `/api/*` enforces the security order without copy-paste. Must preserve the
  login `INVALID_CREDENTIALS` exception (see `.claude/memory/authentication.md`). Build it when
  the 2nd invoice route lands (once there are 3 real examples).
- **Service layer** — one `callUpstream()` (central timeout/error-normalization/logging) + a
  module per upstream (`libs/services/invoice-service.ts`). Parse responses by **schema**, not
  hand-narrowing like `extractMembership`.
- **Schema validation (zod)** for the invoice form (positive amounts, dates via dayjs,
  cross-field `dueDate ≥ invoiceDate`), shared client+server with `z.infer` types. Not worth it
  for 2-field login; worth it for the invoice form.
- **react-query at scale** — a query-key factory (`invoiceKeys.list(params)`), `keepPreviousData`
  for pagination, targeted invalidation on create.
- **Types** — co-locate feature types (`Invoice`, `InvoiceListParams`) with the feature; keep
  cross-cutting types in `shared/type.ts`.
- **Observability** — a request/correlation id generated in `proxy.ts`, threaded into the logger
  and returned as `X-Request-Id`. (No distributed tracing — overkill here.)
- **Test infra** — a `renderWithProviders` helper + MSW for network-level BFF mocking + simple
  payload factories, once the API surface grows.
- **Rate-limit → Redis** — the `checkRateLimit(key)` interface is stable; swapping the in-memory
  map for Redis is a body change (make the signature async at that point).
- **Folder structure** — introduce per-feature subfolders inside each layer
  (`organisms/invoices/`, `page-actions/invoices/`) when the 2nd feature arrives; revisit a full
  `features/*` slice only at ~3 features.

**Explicitly avoided as over-engineering now:** full feature-slice architecture, forcing zustand
before there is shared UI state, `@t3-oss/env`, a DI container, OpenTelemetry.
