# SimpleInvoice

Invoicing web application built for the 101 Digital Web Engineer Assessment (v2.2.4) with a banking-grade security posture.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · axios · @tanstack/react-query · zustand · dayjs · jose · Vitest + React Testing Library · Playwright · pnpm

## Getting started

```bash
pnpm install
cp .env.example .env.local   # then fill in the sandbox credentials
pnpm dev                     # http://localhost:3000
```

Required environment variables are documented in [.env.example](.env.example). Secrets are read only on the server — nothing sensitive ever reaches the browser bundle.

## Architecture (BFF)

The browser only talks to this app's own `/api/*` route handlers. The server performs the OAuth2 token exchange with the 101 Digital identity server, stores `access_token` + `org_token` inside an **encrypted (JWE), httpOnly, SameSite cookie**, and proxies all invoice-service calls. Tokens never reach the client.

See [docs/TECHNICAL.md](docs/TECHNICAL.md) for the full technical reference
(stack, layers, sequence diagrams, security model) and [plan.md](plan.md) for the
delivery roadmap. Per-feature docs live in [docs/features/](docs/features/).

## Scripts

| Command                                        | Purpose                                                          |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm dev` / `pnpm build` / `pnpm start`       | Run / build the app                                              |
| `pnpm typecheck` · `pnpm lint` · `pnpm format` | Static quality gates                                             |
| `pnpm test` · `pnpm test:coverage`             | Unit tests (Vitest + RTL)                                        |
| `pnpm test:e2e`                                | Playwright E2E — Chromium/Firefox/WebKit × desktop/tablet/mobile |
| `pnpm security:scan`                           | Scan the repo for hardcoded credentials                          |

## Project structure

```
src/
├── app/            # App Router routes + BFF route handlers
├── components/     # Atomic design: atoms / molecules / organisms / templates
├── constants/      # Grouped constants
├── helpers/        # Pure utility functions
├── hooks/          # Custom React hooks
├── libs/           # api-handler (browser), upstream-client (server-only), logger, security-headers
├── proxy.ts        # Route protection gate + per-request CSP nonce (Next 16 proxy)
├── page-actions/   # Per-screen actions + react-query hooks
├── shared/type.ts  # Cross-cutting types
└── styles/
```

## Development workflow (Claude Code)

This repo ships an agentic development setup under [.claude/](.claude/): a security guard hook (blocks secret access & dangerous commands), an end-of-task secret scan, a security checklist applied to every task, and three agents — `hermes` (implementation), `code-reviewer` (independent review), `pentest` (local security probing). Conventions live in [CLAUDE.md](CLAUDE.md).
