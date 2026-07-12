# Feature Documentation

Human-facing documentation, **one file per feature**:
`docs/features/<feature-slug>.md`.

Written when a feature is completed (part of the Definition of Done). Audience:
reviewers and teammates — explain how the feature works and how to verify it,
not implementation trivia.

## Each feature doc should cover

1. **Overview** — what the feature does and its entry points (routes/screens).
2. **User flow** — the happy path, step by step.
3. **Architecture** — BFF endpoints involved, upstream 101 Digital APIs called,
   data flow (browser → `/api/*` → upstream).
4. **Validation & errors** — client + server validation rules; error codes used
   (from `src/constants/message-constants.ts`).
5. **Security notes** — how tokens/session/inputs are handled for this feature.
6. **How to test** — unit tests + manual/E2E steps to verify.

Use `_TEMPLATE.md` as the starting point. Add an index line below when you add a doc.

## Index

- [authentication.md](authentication.md) — Login / logout / session (Phase 1, done).
- [invoice-list.md](invoice-list.md) — Invoice list: search / sort / filter / paginate (Phase 2, done).
- [create-invoice.md](create-invoice.md) — Create invoice: validated form → BFF → invoice-service (Phase 3, done).
- [user-profile.md](user-profile.md) — User profile: identity, verification, organisations (done).
