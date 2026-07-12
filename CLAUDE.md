# SimpleInvoice — Claude Project Instructions

@AGENTS.md
@.claude/lessons-learned.md
@.claude/memory/README.md

Invoicing application (101 Digital assessment) built to a **banking-grade security standard**. Next.js 16 (App Router) + TypeScript + Tailwind v4 + pnpm. Original requirements: `../docs/Assessment Project.docx` (summarized in `plan.md`).

## Ask before assuming

When a requirement is ambiguous, under-specified, or you are not confident you understand it fully — **ask the developer instead of guessing.** Also ask (don't silently decide) when: the task can be read more than one way; a decision is hard to reverse or has security/architecture impact; the request seems to conflict with the security checklist or existing conventions; or upstream/API behavior differs from what the docs say. A short clarifying question is cheaper than building the wrong thing. Proceed without asking only for reversible, low-impact choices that clearly follow from the request — and state the assumption you made.

## Mandatory workflow (every task)

1. **Before coding:** read `.claude/security-checklist.md` and the feature's memory file `.claude/memory/<feature>.md` (if it exists) — identify the items and prior knowledge that apply.
2. **Implementation:** delegate every non-trivial feature/bugfix task to the **hermes** agent (`.claude/agents/hermes.md`).
3. **Independent review:** after hermes finishes, ALWAYS run the **code-reviewer** agent on the diff. BLOCKER/MAJOR findings must be fixed and re-reviewed before the task ends.
4. **Pentest:** after completing any feature touching auth/session/API/forms — run the **pentest** agent against the locally running app.
5. **Capture repeated mistakes:** whenever (a) a hook blocks an action, (b) the reviewer/pentest finds a defect, or (c) the same kind of mistake happens a second time — you MUST add a new entry to `.claude/lessons-learned.md` using the format in that file. This is not optional.
6. **Update feature memory:** when a feature is completed or changed, create/update its memory file at `.claude/memory/<feature>.md` (one file per feature; see `.claude/memory/README.md`).
7. **Document the feature:** when a feature is completed, write/update `docs/features/<feature>.md` (see `docs/features/README.md`).
8. **Definition of done:** `pnpm typecheck && pnpm lint && pnpm test` pass, secret scan clean (runs automatically via the Stop hook), the checklist is cross-checked, and the feature's memory + `docs/features` doc are updated.

Automated hooks (see `.claude/settings.json`): PreToolUse blocks reading/modifying secret files and dangerous commands; the Stop hook runs a repo-wide secret scan before every turn ends.

## Git rules (no exceptions)

- **NEVER commit or push on your own initiative.** The developer reviews all changes personally before any commit. Only run `git commit` when the developer explicitly asks for it in the current conversation — never as part of "finishing" a task, and never infer permission from a previous commit approval.
- Leave completed work in the working tree and report which files changed; staging (`git add`) is acceptable only when the developer asks.
- Never use `git push --force`, never rewrite published history, never amend commits you did not create in this session.

## Security boundaries (no exceptions)

- **BFF pattern:** the browser only calls this app's `/api/*` endpoints. `access_token`/`org_token` exist server-side only, inside a JWE-encrypted session cookie (`jose`, key = `SESSION_SECRET`), with `httpOnly + Secure + SameSite=Lax`.
- **Secrets:** read only via `process.env` in server code. Never create a `NEXT_PUBLIC_*` variable holding a secret. Never read/write `.env.local` — add new variables to `.env.example` and ask the user to fill in the value.
- **Validation:** every input is validated on the server (route handler); client-side validation is UX only.
- **Logging:** only through `src/libs/logger.ts` (auto-redacts tokens/passwords). Login / invoice-creation events → `logger.audit`.
- **Headers:** never loosen the security headers/CSP in `next.config.ts` without the user's explicit approval.
- **Error codes & messages:** every error code and every **error/validation/success message** (the API-surfaced, security-relevant copy) lives in `src/constants/message-constants.ts`. Route handlers/page-actions must never hardcode these, and they must stay generic (no upstream/internal detail, no user enumeration). Static presentational labels (field labels, button text, page titles) may live inline in their component.

## Architecture & directory structure

```
src/
├── app/                # App Router: routes + route handlers (BFF). Keep thin — wiring only.
├── components/         # Atomic design — respect the layers:
│   ├── atoms/          #   smallest UI elements, no business logic (Button, Input, Badge)
│   ├── molecules/      #   compositions of atoms (FormField, SearchBox, Pagination)
│   ├── organisms/      #   complete UI blocks (InvoiceTable, LoginForm, InvoiceCreateForm)
│   └── templates/      #   page layout frames (AuthLayout, DashboardLayout)
├── constants/          # Constants grouped by domain — app-constants, cookie-constants,
│                       #   http-constants (HTTP_STATUS), message-constants (error codes +
│                       #   error/validation/success messages). No magic numbers/strings inline.
├── helpers/            # Reusable pure functions (money formatting, dates via dayjs)
├── hooks/              # Custom hooks (use-click-outside, use-debounce, ...)
├── libs/               # Shared logic: api-handler (browser axios), upstream-client
│                       #   (server-only), logger, security-headers, session (jose, Phase 1)
├── proxy.ts            # BFF gate (Next 16 `proxy` convention): route protection + CSP nonce
├── page-actions/       # Per-screen behavior: BFF calls + react-query hooks for each screen
├── shared/type.ts      # Cross-cutting shared types
└── styles/global.css
```

- State: **zustand** for UI state (NEVER stores tokens); **@tanstack/react-query** for server state (invoice list, session status). Dates: **dayjs**. HTTP: **axios** via `src/libs/api-handler.ts` — never call `fetch`/axios directly from components.
- Mark components `"use client"` only when genuinely needed; prefer server components.

## Naming conventions (readable, maintainable)

- Files: `kebab-case.ts(x)` (`invoice-table.tsx`); components export `PascalCase` (`InvoiceTable`).
- Variables/functions: `camelCase` with fully descriptive names — `invoiceListQueryParams`, `isSubmittingLoginForm`; ambiguous abbreviations are forbidden (`data2`, `tmp`, `res`, `arr`).
- Booleans start with `is/has/should/can`; functions start with a verb (`buildInvoicePayload`, `parseInvoiceListQuery`).
- Constants in `SCREAMING_SNAKE_CASE` inside `src/constants/`, split into files by group.
- Types/interfaces: `PascalCase`, no `I`/`T` prefixes. `any` is forbidden — use `unknown` + narrowing.

## Commands

| Command                                        | Purpose                                        |
| ---------------------------------------------- | ---------------------------------------------- |
| `pnpm dev`                                     | Dev server (localhost:3000)                    |
| `pnpm typecheck` / `pnpm lint` / `pnpm format` | Code quality                                   |
| `pnpm test` / `pnpm test:coverage`             | Unit tests (Vitest + RTL)                      |
| `pnpm test:e2e`                                | Playwright — 3 engines × desktop/tablet/mobile |
| `pnpm security:scan`                           | Manual secret scan                             |
