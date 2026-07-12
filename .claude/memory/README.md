# Claude Feature Memory

Project-local, version-controlled memory for Claude. **One file per feature**:
`.claude/memory/<feature-slug>.md` (e.g. `authentication.md`, `invoice-list.md`,
`create-invoice.md`).

## Purpose

Each memory file is Claude's durable working knowledge about a feature — the
non-obvious things that are expensive to re-derive by reading code: key
decisions, gotchas, the exact upstream API quirks, security constraints, and
where the code lives. It is written FOR the next task on that feature.

## Rules (also in CLAUDE.md)

- **When a feature is completed or changed, create/update its memory file.** This
  is part of the Definition of Done, not optional.
- Keep it a distilled fact sheet, not a diary — update in place, don't append
  endless logs. Remove anything that becomes wrong.
- Do NOT store secrets, tokens, or credentials here.
- Do NOT duplicate what the code already states plainly; capture what is NOT
  obvious from the code (why, constraints, upstream behavior, traps).
- Link the matching user-facing documentation in `docs/features/<feature>.md`.

## How memory, docs, and lessons differ

| Location                      | Audience                 | Content                                                 |
| ----------------------------- | ------------------------ | ------------------------------------------------------- |
| `.claude/memory/<feature>.md` | Claude (future tasks)    | Distilled dev knowledge, decisions, gotchas per feature |
| `docs/features/<feature>.md`  | Humans (reviewers, team) | How the feature works, flows, API usage, how to test    |
| `.claude/lessons-learned.md`  | Claude (all tasks)       | Cross-cutting mistakes to never repeat                  |

## Index of feature memories

- [authentication.md](authentication.md) — Login/session (Phase 1, implemented). ⚠️ Records the login-error-message trap (401 → INVALID_CREDENTIALS) and the rate-limit/CSRF decisions.
- [invoice-list.md](invoice-list.md) — Invoice list (Phase 2, implemented). ⚠️ Upstream list response shape undocumented → defensive normalize; query whitelisting is the security gate.
- [create-invoice.md](create-invoice.md) — Create invoice (Phase 3, implemented). ⚠️ Identifiers generated server-side; bank+address required in the form but optional upstream; live-create pending sandbox DB recovery.
- [user-profile.md](user-profile.md) — User profile (implemented). ⚠️ Raw `users/me` carries the membership org-token → `normalizeUserProfile` strips it (token never reaches the browser).
- [notifications.md](notifications.md) — Toasts + global API-error handling (implemented). ⚠️ 401 redirects (no toast); every other error → toast with the code-mapped message. Breadcrumbs via `ROUTE_META` registry.
- [ui-primitives.md](ui-primitives.md) — Shared UI building blocks to REUSE: `Button` (variants), `Badge`, `QueryError`, the `.focus-ring`/`.field-base` CSS classes (global.css), option constants. Check here before hand-rolling a button/field/pill/error-state.

Use `_TEMPLATE.md` as the starting point.
