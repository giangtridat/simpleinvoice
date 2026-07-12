# Feature: Invoice List

- **Status:** Done (Phase 2)
- **Routes / screens:** `/invoices` (page) · `GET /api/invoices`
- **Memory:** `.claude/memory/invoice-list.md`

## Overview

The landing page after login: a searchable, sortable, filterable, paginated list
of invoices. The browser calls only `GET /api/invoices`; the BFF validates the
query, calls the 101 Digital invoice-service with the server-side token, and
returns normalized JSON (no tokens).

## User flow

1. After login the user lands on `/invoices`.
2. They can **search** by invoice number, **filter** by status, **sort** by
   field + order, and page through results.
3. Every control writes to the URL query string, so the view is
   shareable/bookmarkable and survives refresh.

## Architecture

- **BFF:** `GET /api/invoices` → `getSession()` (defense in depth) →
  `parseInvoiceListQuery` (whitelist) → `fetchInvoices` (invoice-service) →
  normalized `{ invoices, paging }`.
- **Service (server-only):** `libs/services/invoice-service.ts` builds the
  upstream URL from validated params (`URLSearchParams`), attaches `Authorization`
  - `org-token`, and normalizes the loosely-documented response defensively.
- **Client:** `InvoiceListView` reads the URL (`useSearchParams`), runs
  `useInvoiceListQuery` (react-query, `keepPreviousData`), and renders the toolbar,
  `InvoiceTable` (table on desktop, cards on mobile), and `Pagination`.

## Validation & errors

- **Query whitelist (server, the real gate):** `pageNum ≥ 1`, `pageSize ≤ 100`,
  `sortBy`/`ordering`/`status` whitelisted, `keyword` trimmed + length-capped. No
  raw string reaches the upstream URL.
- **Error codes:** upstream 401/403 → `SESSION_EXPIRED` (401); upstream 4xx →
  passed through; 5xx/network → `UPSTREAM_UNAVAILABLE` (503). Never forwards
  upstream text.
- **Session expiry → redirect:** a `401` from any BFF call is handled globally by
  the react-query `QueryCache`/`MutationCache` `onError` (`app/providers.tsx`),
  which sends the user to `/login`. The list view does not show a dead "Retry"
  banner for an expired session — it bounces to login instead.
- **States:** loading, error (with Retry, for non-auth errors only), empty
  ("No invoices found." / "This page is empty — go back a page." when a page
  overflows), data.
- **URL history:** filter/search/sort use `router.replace` (no history spam);
  paging uses `router.push` so Back walks through pages.
- **Big-data pagination:** the list is truly server-paginated (only one page —
  `pageSize` ≤ 100 rows — is fetched and rendered), so it scales to large datasets.
  The `Pagination` control shows First/Last, Prev/Next and windowed page numbers
  with `…` gaps, so jumping to page N or the last page is one click at any scale.

## Security notes

- Tokens never reach the browser; the list JSON is normalized server-side.
- All query params are re-validated on the server (client parsing is UX only).
- The proxy already gates `/api/invoices` (not a public path).

## How to test

- **Unit:** `helpers/invoice-query.test.ts`, `libs/services/invoice-service.test.ts`,
  `app/api/invoices/route.test.ts`, `helpers/format.test.ts`,
  `components/organisms/invoice-list-view.test.tsx`.
- **Manual (needs sandbox creds in `.env.local`):** log in → `/invoices` shows the
  list; try search/status/sort/paging and confirm the URL updates and results change.
- **Note:** the exact upstream list-response shape must be confirmed against the
  real sandbox and the `normalizeInvoiceList` field mapping adjusted if needed.
