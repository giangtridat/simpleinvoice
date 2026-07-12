# SimpleInvoice

Invoicing web application built for the 101 Digital Web Engineer Assessment (v2.2.4) with a **banking-grade security posture**.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · axios · @tanstack/react-query · zustand · dayjs · jose · Vitest + React Testing Library · Playwright · pnpm

## Getting started

```bash
pnpm install
cp .env.example .env.local   # then fill in the sandbox credentials
pnpm dev                     # http://localhost:3000
```

Required environment variables are documented in [.env.example](.env.example). Secrets are read only on the server — nothing sensitive ever reaches the browser bundle. Generate `SESSION_SECRET` with `openssl rand -base64 32`.

## Features

1. **Authentication** — a login screen that performs the OAuth2 password grant **server-side**, then stores the access + organisation tokens in an encrypted session cookie. Client-side validation on all fields; the invoice list is the default landing screen after login. Multi-tab login/logout stay in sync.
2. **Invoice list** (`/invoices`) — search (by number), filter (status + date range), sort (date / due date), and true server-side pagination. Every control is URL-driven, so views are shareable, bookmarkable, and survive refresh. Responsive: a table on desktop, cards on mobile.
3. **Create invoice** (`/invoices/create`) — a validated form for a single line item (per the spec). Server-authoritative validation, live-formatted bank fields, whitespace trimmed on submit, per-user rate limiting, a confirmation toast, then a return to the list. Server-generated unique invoice identifiers.

## Screenshots

**Invoice list (desktop)** — search, filter (status + date range), sortable columns, and server-side pagination:

<img src="docs/screenshots/invoice-list-desktop.png" width="760" alt="Invoice list on desktop with search, filter, sort and pagination">

| Login | Create invoice | Invoice list — mobile (cards) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/login.png" width="240" alt="Login screen"> | <img src="docs/screenshots/create-invoice.png" width="240" alt="Create-invoice form"> | <img src="docs/screenshots/invoice-list-mobile.png" width="240" alt="Invoice list on mobile, rendered as stacked cards"> |

The list is a table on desktop and stacked cards on mobile (same URL-driven state). Regenerate all shots with `pnpm screenshots` (needs `pnpm dev` running and a fresh authenticated E2E session — run `pnpm exec playwright test --project=setup` first).

## Demo walkthrough

A 5-step script for reviewing the running app — `pnpm dev`, then sign in with the sandbox user:

1. **Login** (`/login`) — the server does the OAuth2 exchange and seals the tokens into the JWE cookie; you land on the invoice list.
2. **Browse & manage the list** (`/invoices`) — type in **Search** (debounced → URL `keyword`), pick a **Status** / date range, click the **Date** / **Due** column headers to sort (watch the URL update), and page through results. Copy the URL into a new tab → the exact view is restored (URL is the source of truth). Press **F5** → a deliberate reload starts a fresh session (filters cleared).
3. **Create an invoice** (`/invoices/create`) — submit empty to see the top-of-form summary, per-field errors, and the focus jump. Then fill a valid single line item (the sort code auto-formats to `09-01-01`, the line total updates live, whitespace is trimmed on submit) → success toast → back on the list with the new invoice.
4. **Inspect the security in DevTools** — Application ▸ Cookies: `si_session` is `httpOnly` + encrypted (unreadable); no token in `localStorage` or the JS bundle. Network: the browser only ever calls `/api/*`, never 101 Digital directly.
5. **Sign out** — clears the session, and it propagates across tabs.

## Architecture (Backend-for-Frontend)

The browser only talks to this app's own `/api/*` route handlers. The server performs the OAuth2 token exchange with the 101 Digital identity server, stores `access_token` + `org_token` inside an **encrypted (JWE), httpOnly, `SameSite` cookie**, and proxies every membership/invoice-service call. Tokens never reach the client, `localStorage`, or the JS bundle.

```
Browser ──/api/*──▶ Next.js route handler (BFF) ──Bearer + org-token──▶ 101 Digital API
   ▲                     │  reads JWE cookie (server-only), validates input
   └──── normalized JSON ┘  never forwards tokens or upstream error text
```

## 📖 Documentation

**Start with [docs/TECHNICAL.md](docs/TECHNICAL.md) — the full engineering reference** (written for someone new to the project, including juniors new to Next.js): key-concept glossary, layered architecture, Mermaid sequence diagrams, the request lifecycle & route protection, the security model, error/message handling, "how do I…?" recipes, and troubleshooting.

| Document | What's inside |
| --- | --- |
| **[docs/TECHNICAL.md](docs/TECHNICAL.md)** | **Primary technical reference — read this first.** Architecture, diagrams, security model, recipes, FAQ. |
| [plan.md](plan.md) | Delivery roadmap and phase-by-phase status (Phases 0–4). |
| [docs/features/](docs/features/) | One doc per feature — how it works, flows, API usage, how to test: [authentication](docs/features/authentication.md) · [invoice-list](docs/features/invoice-list.md) · [create-invoice](docs/features/create-invoice.md) · [user-profile](docs/features/user-profile.md). |
| [.env.example](.env.example) | Every environment variable, documented. |
| [CLAUDE.md](CLAUDE.md) | Coding conventions, security boundaries, and the development workflow. |

## Security highlights (the assessment's main bonus)

- **Server-side token exchange** — `POST /oauth2/token` (with `client_id`/`client_secret`) runs only in a route handler; the browser calls the app, never the identity server.
- **No secrets in the bundle** — secrets are read via `process.env` in `server-only` modules; no `NEXT_PUBLIC_*` secret ever exists.
- **Secure token storage** — tokens live in a JWE cookie (`jose`, `dir` + `A256GCM`), `httpOnly + Secure + SameSite=Lax`; the session lifetime is decoupled from the access-token expiry so silent refresh works.
- **Session timeout** — an **8h sliding idle timeout** (cookie `maxAge` + JWE `exp`, reset on login and each silent refresh); the ~1h access token is renewed transparently via the refresh token, and an expired/idle session is detected on the next request → redirect to `/login`. Details: [docs/features/authentication.md](docs/features/authentication.md#session-lifecycle--timeout-how-long-a-login-lasts).
- **Server-side validation** — every input is re-validated in the route handler (client validation is UX only); the invoice-list query is whitelisted/clamped.
- **CSRF** — same-origin check on state-changing routes; **rate limiting** on login (per IP + global backstop) and on invoice creation (per user).
- **Strict security headers** — nonce-based CSP (`strict-dynamic`, no `unsafe-inline`), HSTS, `X-Frame-Options: DENY`, `nosniff`, referrer policy; `X-Powered-By` removed. Enforced by an E2E test on every browser.
- **Safe logging** — a central logger auto-redacts tokens/JWE/emails/phones; audit events (login, invoice created) log a non-PII `userId`, never a name/email. Upstream failures are logged server-side (redacted) but the client only ever gets a generic message.

## Testing

| Layer | Command | Coverage |
| --- | --- | --- |
| Unit / component | `pnpm test` · `pnpm test:coverage` | libs, helpers, hooks, page-actions, key organisms (>80% statements/branches/functions/lines) |
| End-to-end | `pnpm test:e2e` | login, list (search/sort/filter/paginate), create (happy path + validation) + the full login→create journey, **session-lost redirect & cross-tab logout sync**, security headers — across **6 projects** (Chromium/Firefox/WebKit × desktop/tablet/mobile), run against a **production build over HTTPS** |

E2E credentials come **only from the environment** (never hardcoded). The unauthenticated checks, client validation, and security-header assertions run without credentials; the authenticated flows (login, list, create, and the full login→create journey) are **skipped** unless you provide the sandbox credentials via `SANDBOX_USERNAME` / `SANDBOX_PASSWORD` (the same values as in `.env.local`):

```bash
SANDBOX_USERNAME=<sandbox user> SANDBOX_PASSWORD=<sandbox password> pnpm test:e2e
```

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Run / build the app |
| `pnpm typecheck` · `pnpm lint` · `pnpm format` | Static quality gates |
| `pnpm test` · `pnpm test:coverage` | Unit tests (Vitest + RTL) |
| `pnpm test:e2e` | Playwright E2E — Chromium/Firefox/WebKit × desktop/tablet/mobile |
| `pnpm screenshots` | Regenerate the README screenshots (reuses the authenticated E2E session) |
| `pnpm security:scan` | Scan the repo for hardcoded credentials |

## Project structure

```
src/
├── app/            # App Router routes + BFF route handlers
├── components/     # Atomic design: atoms / molecules / organisms / templates
├── constants/      # Grouped constants (no magic strings/numbers inline)
├── helpers/        # Pure utility functions
├── hooks/          # Custom React hooks
├── libs/           # api-handler (browser), upstream-client (server-only), logger, rate-limit, session
├── proxy.ts        # Route protection gate + per-request CSP nonce (Next 16 proxy)
├── page-actions/   # Per-screen actions + react-query hooks
├── shared/         # Cross-cutting + feature types
└── styles/
e2e/                # Playwright specs + auth helper
```

## Key design decisions

- **BFF over client-side calls** — the only way to keep tokens off the client per the assessment's security guidance; every data route inherits the same auth/refresh/error handling.
- **URL as the source of truth** for the list — shareable/bookmarkable state, no client/server desync, trivial deep-linking.
- **Atomic design + a field registry** — one source of truth for create-invoice fields drives the type, required list, focus order, and labels, so they can't drift.
- **Defensive upstream parsing** — the invoice-service response shape is loosely documented, so it is normalized into a strict internal contract; the UI never depends on raw upstream JSON.
- **Rotating-refresh single-flight** — concurrent requests share one token refresh, avoiding a logout race from the rotating refresh token.

## Development workflow (Claude Code)

This repo ships an agentic development setup under [.claude/](.claude/): a security guard hook (blocks secret access & dangerous commands), an end-of-task secret scan, a security checklist applied to every task, feature memory, a running lessons-learned log, and agents for implementation, independent review, and local security probing. Conventions live in [CLAUDE.md](CLAUDE.md).
