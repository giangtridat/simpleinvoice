# SimpleInvoice — Technical Documentation

Engineering reference for the SimpleInvoice web app (101 Digital assessment).
**Written to be read by someone new to the project** — including juniors new to
Next.js. It explains not just _what_ the pieces are but _why_ they exist, with
concrete examples and step-by-step recipes.

Diagrams use [Mermaid](https://mermaid.js.org/) (rendered by GitHub/most IDEs).

> Status legend: ✅ implemented (Phase 0 foundation) · 🕒 planned (Phase 1–3).
> Roadmap: [../plan.md](../plan.md) · per-feature docs: [features/](features/) ·
> coding rules: [../CLAUDE.md](../CLAUDE.md).

## Table of contents

1. [What this app does](#1-what-this-app-does)
2. [Prerequisites & first run](#2-prerequisites--first-run)
3. [Key concepts (glossary)](#3-key-concepts-glossary)
4. [Technology stack](#4-technology-stack)
5. [Architecture overview (BFF)](#5-architecture-overview-bff)
6. [Directory structure — where things go](#6-directory-structure--where-things-go)
7. [Layers](#7-layers)
8. [Sequence diagrams](#8-sequence-diagrams)
9. [Request lifecycle & route protection](#9-request-lifecycle--route-protection)
10. [Core data types](#10-core-data-types)
11. [Security model](#11-security-model)
12. [Error & message handling](#12-error--message-handling)
13. [Common recipes ("How do I…?")](#13-common-recipes-how-do-i)
14. [Testing](#14-testing)
15. [Local setup & environment variables](#15-local-setup--environment-variables)
16. [Conventions](#16-conventions)
17. [Troubleshooting / FAQ](#17-troubleshooting--faq)

---

## 1. What this app does

SimpleInvoice is a small invoicing web app with three features:

1. **Login** — the user signs in; the app talks to 101 Digital's identity server
   to authenticate and remembers the user securely.
2. **Invoice list** — the home screen after login: browse invoices with search,
   sorting, filtering, and pagination.
3. **Create invoice** — a form to create a new invoice.

The 101 Digital APIs (identity, membership, invoice) are external services. Our
app sits in front of them and **never lets the browser talk to them directly** —
that indirection is the heart of the design (see [§5](#5-architecture-overview-bff)).

---

## 2. Prerequisites & first run

You need:

- **Node.js 20+** (the project is developed on Node 26).
- **pnpm 9+** (`npm i -g pnpm` if you don't have it). We use pnpm, not npm/yarn.

Then:

```bash
pnpm install                      # install dependencies
cp .env.example .env.local        # create your local secrets file, then edit it
pnpm dev                          # start the dev server → http://localhost:3000
```

Open http://localhost:3000. With no session you are redirected to `/login`
(the login page arrives in Phase 1). A health check lives at
`GET /api/health` and returns `{"status":"ok"}`.

Everyday commands:

| Command                     | What it does                                     |
| --------------------------- | ------------------------------------------------ |
| `pnpm dev`                  | Run the app locally with hot reload              |
| `pnpm build` / `pnpm start` | Production build / run the built app             |
| `pnpm typecheck`            | TypeScript type check (no emit)                  |
| `pnpm lint`                 | ESLint                                           |
| `pnpm format`               | Auto-format with Prettier                        |
| `pnpm test`                 | Unit tests (Vitest), run once                    |
| `pnpm test:watch`           | Unit tests in watch mode                         |
| `pnpm test:e2e`             | End-to-end tests (Playwright)                    |
| `pnpm security:scan`        | Scan the repo for accidentally committed secrets |

---

## 3. Key concepts (glossary)

New to the stack? Read this first — the rest of the doc assumes these terms.

- **BFF (Backend-for-Frontend).** A thin server that sits between the browser and
  the real backend. The browser calls _our_ server; _our_ server calls 101
  Digital. **Why:** it lets us keep secrets and tokens on the server, out of the
  browser. Here the BFF is the Next.js server (Route Handlers + `proxy.ts`).
- **Route Handler.** A Next.js file (`src/app/api/<name>/route.ts`) that handles
  an HTTP request to `/api/<name>` on the server. This is where our BFF endpoints
  live. It exports functions named after HTTP verbs: `GET`, `POST`, …
- **Server Component vs Client Component.** In the Next.js App Router, components
  render on the **server** by default (no JS shipped, can read secrets). Adding
  `"use client"` at the top makes a component run in the **browser** (needed for
  state, effects, event handlers). Prefer server components; opt into client only
  when you need interactivity.
- **`proxy.ts`.** Next.js 16's request gate (the renamed successor to
  `middleware`). It runs on the server **before** any page/handler and does two
  jobs: (1) redirect unauthenticated users to `/login`, (2) set the CSP header.
- **Session cookie.** After login we store the user's tokens in a browser cookie
  named `si_session`. The cookie is `httpOnly` (JavaScript can't read it) and its
  contents are **encrypted** — see JWE.
- **JWE vs JWT/JWS — why we encrypt, not just sign.** "JWT" is an umbrella; the
  common form is **JWS (signed)** — the payload is only base64url-encoded and
  **anyone who sees the token can read it**; the signature proves it wasn't
  tampered with, not that it's secret. **JWE (JSON Web Encryption)** actually
  **encrypts** the payload. Our cookie holds the real upstream credentials
  (`access_token`, `org_token`), so a signed-only JWT would leave those tokens
  readable to anyone who sees the raw cookie value (browser DevTools shows
  httpOnly cookie values; TLS-terminating proxies/logs may capture it). We use
  the `jose` library with JWE so the cookie is unreadable without the server's
  `SESSION_SECRET`. `httpOnly` blocks JS/XSS from reading it; JWE is the
  defense-in-depth layer for every other way the cookie value could be seen.
  (The textbook alternative — a server-side session store holding an opaque
  session id — is avoided here to stay stateless; see the design note in
  [../.claude/memory/authentication.md](../.claude/memory/authentication.md).)
- **access_token / org_token.** Credentials issued by 101 Digital that authorize
  API calls. **They must never reach the browser** — they live only inside the
  encrypted server-side cookie and are attached to upstream calls on the server.
- **CSP (Content-Security-Policy) & nonce.** An HTTP header telling the browser
  which scripts are allowed to run — a strong defense against XSS. A **nonce** is
  a random one-time value generated per request; only scripts carrying that nonce
  run. **Why:** an attacker who injects a `<script>` can't guess the nonce, so it
  won't execute.
- **`server-only`.** A tiny package. Importing it in a file makes the **build
  fail** if that file ever gets bundled into the browser. **Why:** it guarantees
  our token-handling code (`upstream-client.ts`) can never leak to the client.
- **Atomic design.** A way to organize UI components by size/complexity: **atoms**
  (Button, Input) → **molecules** (a labelled field) → **organisms** (a whole
  form) → **templates** (page layouts). **Why:** predictable place for every
  component; small pieces are reused.
- **react-query (@tanstack/react-query).** A library that fetches and caches
  server data in the browser (loading/error/refetch handled for you). We use it
  for the invoice list and session status.
- **zustand.** A tiny state manager for **UI-only** state (e.g. "is this dropdown
  open"). It must **never** hold tokens or server data.

---

## 4. Technology stack

| Concern         | Technology                         | Notes                                                                       |
| --------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| Framework       | **Next.js 16** (App Router)        | Server Components by default; BFF via Route Handlers + `proxy.ts`           |
| Language        | **TypeScript** (strict)            | `any` forbidden; use `unknown` + narrowing                                  |
| Styling         | **Tailwind CSS v4**                | Utility classes, mobile-first, responsive                                   |
| HTTP client     | **axios**                          | Two clients: browser (`bffApiClient`) and server-only (`upstreamApiClient`) |
| Server state    | **@tanstack/react-query** 🕒       | Invoice list, session status                                                |
| UI state        | **zustand** 🕒                     | UI-only; NEVER stores tokens                                                |
| Dates           | **dayjs**                          | Formatting + validation                                                     |
| Session crypto  | **jose** (JWE) 🕒                  | Encrypts the session cookie payload                                         |
| Server boundary | **server-only**                    | Build fails if server code leaks into the client bundle                     |
| Formatting      | **Prettier** (+ tailwind plugin)   | `pnpm format`                                                               |
| Unit tests      | **Vitest** + React Testing Library | Fast, Jest-like API                                                         |
| E2E tests       | **Playwright**                     | 3 engines × desktop/tablet/mobile (6 projects)                              |
| Package manager | **pnpm**                           | Strict lockfile; `pnpm audit` clean                                         |

---

## 5. Architecture overview (BFF)

The single most important idea: **the browser only ever talks to our own
`/api/*` endpoints.** All calls to 101 Digital happen on the server, where the
tokens live. Tokens never reach the browser.

```mermaid
flowchart LR
  subgraph Browser
    UI["React UI<br/>(components, react-query, zustand)"]
  end
  subgraph "Next.js server (our app)"
    PX["proxy.ts<br/>(auth gate + CSP nonce)"]
    RH["Route Handlers<br/>/api/*"]
    SESS["session lib<br/>(JWE, jose)"]
    UP["upstream-client.ts<br/>(server-only axios)"]
  end
  subgraph "101 Digital (sandbox)"
    IDP["WSO2 identity<br/>/oauth2/token"]
    MEM["membership-service<br/>/users/me"]
    INV["invoice-service<br/>/invoices"]
  end

  UI -- "httpOnly cookie (JWE)" --> PX
  PX --> RH
  RH <--> SESS
  RH --> UP
  UP --> IDP
  UP --> MEM
  UP --> INV
```

**Trust boundary:** everything left of the Route Handlers is untrusted (the
browser). `access_token` / `org_token` exist only to the right of it. The
`server-only` import in `upstream-client.ts` enforces this at build time.

**Walkthrough — what happens when a logged-in user opens the invoice list:**

1. The browser requests `/invoices`. `proxy.ts` sees a valid `si_session` cookie
   and lets it through (adding a CSP nonce).
2. The page renders and react-query calls our BFF: `GET /api/invoices?...`.
3. The `/api/invoices` Route Handler decrypts the session cookie, reads the
   tokens, and calls 101 Digital's invoice-service with those tokens.
4. It returns clean JSON to the browser — **with no tokens in it**.

Notice the browser never saw a token and never called 101 Digital directly.

---

## 6. Directory structure — where things go

```
src/
├── app/                 # Next.js App Router. Pages AND BFF Route Handlers (/api/*). Keep thin.
│   ├── api/health/route.ts   # example Route Handler (public health check)
│   ├── layout.tsx            # root layout (forces dynamic rendering for CSP nonce)
│   └── page.tsx              # "/" → redirects to the invoice list
├── components/          # UI, organized by Atomic Design:
│   ├── atoms/           #   smallest pieces (Button, Input) — no business logic
│   ├── molecules/       #   small combos (a labelled form field)
│   ├── organisms/       #   full blocks (LoginForm, InvoiceTable)
│   └── templates/       #   page layout frames (AuthLayout, DashboardLayout)
├── constants/           # Grouped constants:
│   ├── app-constants.ts       #   routes, list defaults, statuses
│   ├── cookie-constants.ts     #   session cookie name + options
│   └── message-constants.ts    #   error codes + all user-facing messages
├── helpers/             # Pure reusable functions (formatting money/dates)
├── hooks/               # Custom React hooks (e.g. use-click-outside)
├── libs/                # Shared logic:
│   ├── api-handler.ts         #   bffApiClient (browser) + toApiError()
│   ├── upstream-client.ts      #   upstreamApiClient (SERVER ONLY) + auth headers
│   ├── logger.ts               #   redacting logger (never logs secrets/PII)
│   ├── security-headers.ts     #   builds the CSP string
│   └── session.ts 🕒           #   JWE encrypt/decrypt of the session cookie
├── page-actions/        # Per-screen logic: BFF calls + react-query hooks
├── proxy.ts             # The request gate (auth + CSP). Runs before everything.
├── shared/type.ts       # Cross-cutting TypeScript types
└── styles/global.css    # Tailwind entry + globals
```

> **Import alias `@/`:** imports like `@/libs/logger` mean `src/libs/logger` —
> `@/` is a path alias for `src/` configured in `tsconfig.json`. Always use it
> instead of long relative paths (`../../libs/...`).

**Rule of thumb — where does my new code go?**

- A reusable button/input → `components/atoms`. A whole form → `components/organisms`.
- A new server endpoint → `src/app/api/<name>/route.ts`.
- Logic for one screen (fetching, mutations) → `page-actions/`.
- A pure function used in many places → `helpers/`. Cross-cutting HTTP/log/crypto → `libs/`.
- A constant → the matching file in `constants/` (never a magic string inline).

---

## 7. Layers

Requests flow top-down; each layer has one responsibility.

| Layer               | Location                         | Responsibility                                      |
| ------------------- | -------------------------------- | --------------------------------------------------- |
| **Presentation**    | `src/components/**`              | UI only — atoms → molecules → organisms → templates |
| **Screen logic**    | `src/page-actions/**` 🕒         | Per-screen BFF calls + react-query hooks            |
| **Routing / pages** | `src/app/**`                     | Pages + BFF Route Handlers (kept thin — wiring)     |
| **Edge gate**       | `src/proxy.ts`                   | Route protection + per-request CSP nonce            |
| **Shared logic**    | `src/libs/**`                    | HTTP clients, logger, security-headers, session     |
| **Constants**       | `src/constants/**`               | Routes, cookies, messages/error codes               |
| **Types**           | `src/shared/type.ts`             | Cross-cutting types                                 |
| **Helpers / hooks** | `src/helpers/**`, `src/hooks/**` | Pure utilities, custom hooks                        |

**Two HTTP clients, one boundary** — this is the crux of the security design:

```ts
// Browser code imports THIS. It only calls our own /api/* and carries no tokens.
import { bffApiClient } from "@/libs/api-handler";
await bffApiClient.get("/api/invoices");

// Server code (Route Handlers) imports THIS. It calls 101 Digital with tokens.
// The `import "server-only"` at the top makes the build fail if a browser file
// ever imports it — so tokens can never leak into the client bundle.
import { upstreamApiClient, buildUpstreamAuthHeaders } from "@/libs/upstream-client";
```

---

## 8. Sequence diagrams

### 8.1 Login (🕒 Phase 1)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant P as proxy.ts
  participant L as /api/auth/login
  participant I as WSO2 identity
  participant M as membership-service
  participant S as session lib (jose)

  B->>P: POST /api/auth/login {username, password}
  P->>L: forward (public path)
  L->>L: validate input (server-side)
  L->>I: POST /oauth2/token (client_id/secret from env)
  I-->>L: access_token (+ expires_in)
  L->>M: GET /users/me (Bearer access_token)
  M-->>L: org_token = memberships[0].token, organisationId
  L->>S: encrypt {accessToken, orgToken, orgId, user, exp} → JWE
  S-->>L: si_session cookie (httpOnly, Secure, SameSite=Lax)
  L-->>B: 200 {user} + Set-Cookie  (NO tokens in body)
  Note over L,B: Wrong password → 401 INVALID_CREDENTIALS (generic, no user enumeration)
```

### 8.2 List invoices (🕒 Phase 2)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (react-query)
  participant P as proxy.ts
  participant H as /api/invoices (GET)
  participant S as session lib
  participant V as invoice-service

  B->>P: GET /api/invoices?page&size&sort&status&keyword
  P->>P: has si_session cookie? (else 401/redirect)
  P->>H: forward + CSP nonce
  H->>S: decrypt si_session → {accessToken, orgToken}
  H->>H: whitelist + parse query params
  H->>V: GET /invoice-service/.../invoices (Bearer + org-token)
  V-->>H: paginated invoices
  H-->>B: 200 normalized JSON (no tokens)
```

### 8.3 Create invoice (🕒 Phase 3)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (form)
  participant H as /api/invoices (POST)
  participant S as session lib
  participant V as invoice-service

  B->>H: POST /api/invoices {invoice}
  H->>S: decrypt si_session
  H->>H: validate body (amounts>0, dates via dayjs, dueDate≥invoiceDate)
  H->>V: POST /invoices (Bearer + org-token + Operation-Mode: SYNC)
  V-->>H: created invoice
  H-->>B: 201 {message: SUCCESS_MESSAGES.INVOICE_CREATED}
  Note over B: On success → invalidate list query → redirect /invoices
```

> `Operation-Mode: SYNC` is a header the invoice-service requires so it processes
> the create synchronously and returns the created invoice in the response.

---

## 9. Request lifecycle & route protection

`src/proxy.ts` (Next 16 `proxy` convention — the renamed `middleware`) runs on
the Node runtime before every non-static request:

```mermaid
flowchart TD
  A[Incoming request] --> B{"Static asset? (root file or /assets/, non-/api)"}
  B -- yes --> Z["next: serve as-is"]
  B -- no --> C["Generate nonce + build CSP"]
  C --> D{"Has si_session cookie?"}
  D -- no --> E{"Public path? (/login, /api/auth/login, /api/health)"}
  E -- "no, /api" --> F["401 UNAUTHENTICATED + CSP"]
  E -- "no, page" --> G["redirect /login + CSP"]
  E -- yes --> H
  D -- yes --> I{"path == /login?"}
  I -- yes --> J["redirect /invoices + CSP"]
  I -- no --> H["next: set x-nonce + CSP on request & response"]
```

Key points a junior should not miss:

- **The proxy only checks that the cookie EXISTS**, not that it's valid. Real
  verification (decrypting the JWE, checking authorization) happens inside each
  Route Handler. This is **defense in depth** — never trust the proxy alone.
- **Segment-aware public check:** `/login` is public, but `/login-attacker` is
  NOT (we compare path segments, not a naive prefix).
- **Static-asset bypass is narrow:** only a single root file (`/logo.svg`) or
  `/assets/**`, and never `/api/*`. A nested route ending in `.js` (e.g. a future
  `/invoices/report.js`) still goes through the auth gate.

---

## 10. Core data types

Defined in `src/shared/type.ts` (cross-cutting) and `src/constants`:

```ts
// The decrypted session, available ONLY on the server after decrypting the cookie.
interface SessionPayload {
  accessToken: string; // 101 Digital access token — never sent to the browser
  orgToken: string; // organisation token — never sent to the browser
  organisationId: string;
  userName: string;
  expiresAt: number; // unix seconds when the access token expires
}

// The single error shape every BFF endpoint returns to the browser.
interface ApiErrorResponse {
  error: { code: string; message: string };
}

// Standard wrapper for list endpoints.
interface PaginatedResponse<TItem> {
  data: TItem[];
  paging: { pageNumber: number; pageSize: number; totalRecords: number };
}
```

Useful constants: `APP_ROUTES` / `BFF_API_ROUTES` / `INVOICE_LIST_DEFAULTS` /
`INVOICE_STATUSES` in `constants/app-constants.ts`; `SESSION_COOKIE_NAME` and
`buildSessionCookieOptions()` in `constants/cookie-constants.ts`.

---

## 11. Security model

Security is the top scoring criterion for this project. Each control, in plain
terms:

| Control                     | What & why                                                                                                                                   | Status              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| **BFF proxy**               | Browser calls only `/api/*`; tokens stay on the server → they can't be stolen from the browser                                               | ✅                  |
| **server-only enforcement** | `import "server-only"` in `upstream-client.ts` → build fails if token code is pulled into the browser bundle                                 | ✅                  |
| **Session storage**         | Tokens live in an encrypted (JWE) `httpOnly + Secure + SameSite=Lax` cookie → not readable by JS, unreadable if leaked                       | 🕒 (cookie opts ✅) |
| **Secrets**                 | Read only from `process.env` on the server; no `NEXT_PUBLIC_*` secrets; `.env.local` git-ignored, `.env.example` committed                   | ✅                  |
| **Strict CSP**              | Per-request **nonce + `strict-dynamic`**, no `unsafe-inline` scripts → injected scripts can't run (`security-headers.ts`, set in `proxy.ts`) | ✅                  |
| **Static headers**          | HSTS, X-Frame-Options DENY (no clickjacking), nosniff, Referrer-Policy, Permissions-Policy, no `X-Powered-By` (`next.config.ts`)             | ✅                  |
| **Input validation**        | Every input validated **on the server** (client validation is UX only)                                                                       | 🕒                  |
| **Rate limiting**           | `/api/auth/login` throttled → slows brute force                                                                                              | 🕒                  |
| **Generic errors**          | `message-constants.ts`; `toApiError` maps status→code and never forwards upstream text → no info leak / user enumeration                     | ✅                  |
| **Redacting logger**        | `libs/logger.ts` redacts tokens/passwords/PII in both message and context                                                                    | ✅                  |

Full PASS/FAIL list: [../.claude/security-checklist.md](../.claude/security-checklist.md).
Golden rule for juniors: **never put a token, secret, or `access_token` anywhere
the browser can read it** — not in a response body, a readable cookie, a store,
a URL, or a `NEXT_PUBLIC_*` variable.

---

## 12. Error & message handling

**All** user-facing text and error codes live in one file:
`src/constants/message-constants.ts`. Nothing hardcodes a user-facing string
anywhere else.

```mermaid
flowchart LR
  UP[upstream/axios error] --> TAE["toApiError()"]
  TAE --> ECF["errorCodeForHttpStatus(status)"]
  ECF --> CODE[ErrorCode]
  CODE --> GEM["getErrorMessage(code)"]
  GEM --> RESP["ApiErrorResponse<br/>{code, message}"]
```

- `ERROR_CODES` — stable machine codes (`UNAUTHENTICATED`, `VALIDATION_FAILED`, …).
- `ERROR_MESSAGES` — the generic, non-revealing text shown per code.
- `SUCCESS_MESSAGES` — success copy (e.g. `INVOICE_CREATED`).
- ⚠️ **Login exception:** the generic normalizer maps HTTP 401 →
  `UNAUTHENTICATED`. But the login route must instead return
  `INVALID_CREDENTIALS` on a bad password — do NOT run the login failure through
  `toApiError`. (See [../.claude/memory/authentication.md](../.claude/memory/authentication.md).)

---

## 13. Common recipes ("How do I…?")

**…add a new user-facing message or error code?**
Edit `src/constants/message-constants.ts`: add to `ERROR_CODES`, then its text in
`ERROR_MESSAGES` (or `SUCCESS_MESSAGES`). Never write the string inline in a
component. The test in `message-constants.test.ts` checks every code has a message.

**…add a new BFF endpoint?**
Create `src/app/api/<name>/route.ts` and export the verb you need:

```ts
// src/app/api/example/route.ts  (SERVER file — safe to use tokens here)
import { upstreamApiClient, buildUpstreamAuthHeaders } from "@/libs/upstream-client";
import { toApiError } from "@/libs/api-handler";

export async function GET() {
  try {
    // 1. decrypt session (session lib) → get tokens
    // 2. call upstream with buildUpstreamAuthHeaders(session)
    // 3. return normalized JSON (NEVER include tokens)
    return Response.json({ data: [] });
  } catch (error) {
    return Response.json(toApiError(error), { status: 502 });
  }
}
```

> The session lib used in step 1 (`src/libs/session.ts`) arrives in **Phase 1** —
> in the current Phase 0 there are no token-backed endpoints yet, so don't go
> looking for that file. `/api/health` is the only real handler today.

Then add its path to `BFF_API_ROUTES` in `app-constants.ts`. If it must be
reachable without a session, also add it to `PUBLIC_PATHS` in `proxy.ts`.

**…call the BFF from the browser?**
Use `bffApiClient` (never `fetch`/axios directly, never a 101 Digital URL):

```ts
import { bffApiClient } from "@/libs/api-handler";
const { data } = await bffApiClient.get("/api/invoices");
```

**…log something safely?**
Always go through the logger — it redacts tokens/passwords/PII automatically.
Never `console.log`.

```ts
import { logger } from "@/libs/logger";
logger.info("fetched invoices", { count: 10 });
logger.audit("LOGIN_SUCCESS", { userName }); // security-relevant events
```

**…add a UI component?**
Pick the atomic layer (atom/molecule/organism/template), create
`component-name.tsx` (kebab-case file, `PascalCase` export), and re-export it from
the layer's `index.ts`. Add `"use client"` only if it needs state/effects/events.

**…add a constant?**
Put it in the matching `constants/*.ts` file (`SCREAMING_SNAKE_CASE`). No magic
strings/numbers inline.

---

## 14. Testing

| Level    | Tool                                           | Scope                                                                                                                    |
| -------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Unit     | Vitest + React Testing Library                 | libs (logger redaction, security-headers, message registry, cookie options), helpers, hooks, page-actions, key organisms |
| E2E      | Playwright                                     | Login, list (search/sort/filter/paginate), create — across Chromium/Firefox/WebKit × desktop/iPad/iPhone/Pixel           |
| Security | pentest agent + `e2e/security-headers.spec.ts` | Headers present, tokens never exposed, 401s, rate limit, no error leakage                                                |

- Run unit tests: `pnpm test` (or `pnpm test:watch` while developing).
- Run E2E: `pnpm test:e2e` (first time: `pnpm exec playwright install` to download browsers).
- Unit test files live next to the code as `*.test.ts`; E2E specs live in `e2e/`.
- E2E readiness is probed against `GET /api/health` (public, always 200).

---

## 15. Local setup & environment variables

Secrets are **server-only** and read from `.env.local` (git-ignored). Copy the
template and fill it in:

```bash
cp .env.example .env.local
# generate a session key:
openssl rand -base64 32          # paste as SESSION_SECRET
```

| Variable           | What it is                                                                       |
| ------------------ | -------------------------------------------------------------------------------- |
| `AUTH_BASE_URL`    | 101 Digital identity server (WSO2) base URL — used for the OAuth2 token exchange |
| `API_BASE_URL`     | 101 Digital API gateway base URL — membership-service and invoice-service        |
| `CLIENT_ID`        | OAuth2 client id (provided by 101 Digital for the sandbox)                       |
| `CLIENT_SECRET`    | OAuth2 client secret — **never** exposed to the browser                          |
| `SANDBOX_USERNAME` | Sandbox test user (optional; the login form collects credentials)                |
| `SANDBOX_PASSWORD` | Sandbox test password                                                            |
| `SESSION_SECRET`   | 32+ char random key used to encrypt the session cookie (JWE)                     |

⚠️ Never prefix any of these with `NEXT_PUBLIC_` — that would inline the value
into the browser bundle. Never commit `.env.local`.

---

## 16. Conventions

- **Naming:** files `kebab-case`; components `PascalCase`; vars/functions
  descriptive `camelCase` (no `data2`/`tmp`/`res`); booleans start `is/has/should/can`;
  constants `SCREAMING_SNAKE_CASE`; no `I`/`T` type prefixes; **no `any`** (use
  `unknown` + narrowing).
- **Atomic design:** each component in the correct layer; keep business logic out
  of UI (put it in `page-actions`/`hooks`/`libs`).
- **Comments** explain _why_/constraints, not _what_ the next line does.
- **Definition of done:** `pnpm typecheck && pnpm lint && pnpm test` pass, secret
  scan clean, security checklist cross-checked, and the feature's memory
  (`.claude/memory/<feature>.md`) + `docs/features/<feature>.md` updated.
- **Automated guards:** a PreToolUse hook blocks reading/writing secret files and
  dangerous commands; a Stop hook runs a repo-wide secret scan. See
  [../.claude/settings.json](../.claude/settings.json).

Full rules & agent workflow: [../CLAUDE.md](../CLAUDE.md).

---

## 17. Troubleshooting / FAQ

- **`/login` returns 404.** Expected in Phase 0 — the login page is built in
  Phase 1. The proxy correctly redirects there; the route just doesn't exist yet.
- **App won't start / crypto error about `SESSION_SECRET`.** Make sure
  `.env.local` exists and `SESSION_SECRET` is set (`openssl rand -base64 32`).
- **A style/script is blocked in the browser console (CSP error).** The strict
  CSP allows only nonce'd scripts. In dev, `unsafe-eval`/inline styles are enabled
  automatically; in production, use the nonce (Next injects it into its own
  scripts). Don't add inline `<script>` without a nonce.
- **`pnpm test:e2e` fails to launch a browser.** Run `pnpm exec playwright install`.
- **My command was blocked by "SECURITY GUARD".** The guard blocks touching
  secret files (`.env.local`, keys) and destructive commands. Use `.env.example`
  for structure; if you truly need the action, do it yourself outside the agent.
- **I need to see a token to debug.** You shouldn't — that's the point. Use
  `logger` (it redacts) and inspect the decrypted `SessionPayload` shape from
  types, not real values.
