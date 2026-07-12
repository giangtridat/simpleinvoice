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

- [authentication.md](authentication.md) — Login/session (Phase 1, planned). ⚠️ Contains the login-error-message trap (401 → must return INVALID_CREDENTIALS, not the generic normalizer).

Use `_TEMPLATE.md` as the starting point.
