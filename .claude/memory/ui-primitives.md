# Memory: Shared UI primitives (reuse these)

Before writing a new button/field/pill/error-state, REUSE these — they centralize
styling so it changes in one place.

## Shared CSS classes (`src/styles/global.css`, `@layer components`)

Pure-style fragments are Tailwind component classes (NOT JS consts — there is no
`ui-constants.ts`). Just add the class name to a `className` string:

- `.focus-ring` — accessible focus-visible outline. Add `focus-ring` to every
  interactive control (Button, links in breadcrumbs/dashboard-layout, pagination,
  sortable headers, not-found). Defined via `@apply` so it changes in one place.
- `.field-base` — base look for a text/date/select field (44px, bordered, focus
  ring). Used by the `Select` atom and the invoice date-range inputs.
- EXCEPTIONS: `global-error.tsx` keeps its focus ring inline (the root error
  boundary must be dependency-free); `TextInput` keeps its own class (invalid-state
  + full-width concerns `.field-base` doesn't cover).

## Option constants (`src/constants/app-constants.ts`)

- `INVOICE_STATUS_OPTIONS`, `INVOICE_SORT_OPTIONS` — dropdown option lists live here,
  not inline in the view.

## Components

- `atoms/button.tsx` — `Button` with `variant="primary" | "secondary"` + `fullWidth`
  - `isLoading`/`loadingText`. Use for EVERY button (login submit = primary+fullWidth;
    Retry/Clear filters/Sign out/Go-to-last-page = secondary). Do NOT hand-roll a
    `border-zinc-300 …` button className again.
- `atoms/badge.tsx` — generic `Badge` (tones neutral/success/danger/info). Use for
  any pill (profile account status, Verified/Not-verified, membership role).
  `StatusBadge` stays separate ONLY because it maps the closed `InvoiceStatus` union
  to colors exhaustively.
- `molecules/query-error.tsx` — `QueryError({ error, onRetry })` = the standard
  react-query error state (safe message via `parseBffError` + Retry). Used by the
  invoice list AND profile; every new data screen should reuse it.
