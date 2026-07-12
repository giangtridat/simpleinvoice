# Memory: Invoice List (Phase 2)

- **Status:** Implemented (Phase 2). Real data needs valid sandbox creds — without them the list shows a "session expired" error (the fake/absent token is rejected upstream).
- **Docs:** `docs/features/invoice-list.md`

## What it does

Authenticated invoice list with **search** (keyword), **filter** (status), **sort**
(field + order), **pagination**. URL is the source of truth for all four (shareable/
bookmarkable). BFF `GET /api/invoices` whitelists every param and forwards to the
invoice-service; tokens stay server-side.

## Key files

- `src/app/api/invoices/route.ts` — BFF GET (getSession → whitelist query → fetch → normalize).
- `src/libs/services/invoice-service.ts` (server-only) — `fetchInvoices` + `normalizeInvoiceList` (defensive parse).
- `src/libs/bff-error.ts` — maps upstream errors → safe response (401/403 → SESSION_EXPIRED; 5xx → 503).
- `src/helpers/invoice-query.ts` — `parseInvoiceListQuery` (the whitelist gate), `toUpstreamSearchParams`, `toBrowserQuery`. Used by BOTH server (route) and client (URL state).
- `src/helpers/format.ts` — `formatDate` (dayjs), `formatMoney` (Intl).
- `src/page-actions/invoice-list-actions.ts` — `invoiceKeys` factory + `useInvoiceListQuery` (`keepPreviousData`).
- UI: `organisms/invoice-list-view.tsx` (client orchestrator: URL state + query + states),
  `organisms/invoice-table.tsx` (table desktop / cards mobile), `molecules/{search-box,pagination}.tsx`,
  `atoms/{status-badge,select}.tsx`, `hooks/use-debounced-value.ts`.

## Traps / decisions

- ✅ **Real sandbox shape now CONFIRMED** (was undocumented): envelope is
  `{ data: [...], paging: { pageNumber, pageSize, totalRecords } }`. `normalizeInvoiceList`
  still parses all plausible envelopes defensively (checks `root.data` for an array BEFORE
  unwrapping — see [[lessons-learned]] L15) and reads `pageNumber`/`totalRecords`.
- ⚠️ **`status` is an ARRAY `[{key, value:boolean}]`**, NOT a string — the active status is the
  entry with `value===true` (`extractStatus`). Reading it as a string left the STATUS column
  blank. `customer` is `{firstName,lastName,...}` (may be absent → "—"). Amount = `totalAmount` +
  `currency` (there's also `currencySymbol`, `balanceAmount`, `totalPaid`, `items`, `createdAt`).
- ⚠️ **Sort default is `INVOICE_DATE` (a VISIBLE column), not `CREATED_DATE`.** CREATED_DATE sorts
  by a hidden `createdAt` field, so the DATE column looked unsorted. UI sorts only by fields that
  map to a column: **Date (INVOICE_DATE) / Due (DUE_DATE)** via clickable table headers (▲/▼ +
  `aria-sort`, toggle direction) AND a combined "Sort" dropdown (field:ordering) for mobile.
  Verified upstream: INVOICE_DATE/DUE_DATE sorts return sorted results; CREATED_DATE stays in the
  whitelist for URL robustness but isn't offered in the UI.
- **Sorting UI**: desktop sorts via clickable table headers only; the combined "Sort" dropdown is
  `md:hidden` (mobile fallback, since cards have no headers). Filters: status + **date-range
  (`fromDate`/`toDate`)** — validated `YYYY-MM-DD`, an inverted range (from>to) is dropped.
  Sandbox-verified the date range filters by **`invoiceDate`** (the "Date" column) and returns
  correctly-bounded results.
- **F5/refresh KEEPS filters** (URL is the state source — shareable/bookmarkable, by design; no
  desync — controls sync from the URL on mount). A **"Clear filters"** button (shown only when a
  filter/search is active) resets search+status+date-range to default in one click (sort kept).
- **Pagination**: windowed page buttons + first/last/prev/next + a **"Go to page" input** (jump
  when there are many pages; clamped to [1, totalPages], hidden when only 1 page).
- **Query whitelisting is the security gate** (checklist §4): pageSize clamped ≤100, pageNum ≥1,
  sortBy/ordering/status whitelisted, keyword trimmed+truncated. NEVER concatenate raw input into
  the upstream URL — always `URLSearchParams`. Server re-validates (client validation is UX only).
- ⚠️ **A list param lives in THREE serializers** — `toBrowserQuery` (URL), `toRequestParams`
  (browser→BFF axios params, `invoice-list-actions.ts`), `toUpstreamSearchParams` (BFF→upstream).
  Adding one means editing ALL THREE — the date filter shipped dead once because `toRequestParams`
  was missed (see [[lessons-learned]] L16). `INVOICE_SORT_FIELDS` now only `INVOICE_DATE/DUE_DATE`
  (both visible columns; CREATED_DATE dropped so the sort control can't desync).
- ⚠️ **`INVOICE_STATUSES` must EXACTLY match the upstream's list (case-sensitive):**
  `Due, Overdue, Paid, Cancelled, Rejected`. Sandbox-verified — an invalid/wrong-case status
  (e.g. the old `Draft`/`Submitted`, or `PAID`) returns upstream **400** → mapped to
  VALIDATION_FAILED, so the filter dropdown shows a "check the fields" error. The whitelist means a
  bad manual `?status=` just drops to no-filter, but the DROPDOWN options come from this enum, so
  wrong values here = broken filter. `status-badge.tsx` colors mirror these keys.
- **URL state**: `applyParams` resets `pageNum` to 1 on filter/search/sort change, keeps it on page change.
  It uses `router.replace` for filter/search/sort churn (don't spam history) and `router.push` only for
  paging (so Back walks through pages). The filter test asserts `replace` is called and `push` is not.
- **Session-expiry redirect is GLOBAL, not per-view** (checklist §2): a 401 from any BFF query/mutation
  redirects to `/login` via the QueryCache/MutationCache `onError` in `src/app/providers.tsx`
  (`redirectOnSessionExpiry`). The list view does NOT handle 401 itself — don't add a local redirect;
  it would double-fire. A stale-token list request therefore bounces to login, not a dead "Retry" banner.
- **SearchBox ↔ URL sync**: SearchBox adjusts its input state during render when `initialValue` (URL-derived)
  changes — the React-recommended "adjust state on prop change" pattern, NOT a `setState`-in-`useEffect`
  (lint `react-hooks/set-state-in-effect`) and NOT a ref mutation during render (lint `react-hooks/refs`).
  The debounce effect emits only when `debounced.trim() !== initialValue`, so writing the value back to the
  URL naturally stops the loop — no `lastEmitted` ref needed.
- **react-query**: `placeholderData: keepPreviousData` → previous page stays visible (dimmed) while the next loads.
- **Pagination overflow**: pagination renders whenever `paging.total > 0` (even if the current page is empty),
  and the empty message distinguishes an overflowed page ("This page is empty — go back a page.") from a
  genuinely empty result ("No invoices found.").
- **Big-data pagination**: `Pagination` shows First/Last + Prev/Next + windowed numbered pages with `…` gaps
  (`getPaginationItems(current, totalPages)` — pure & unit-tested), so a jump to page N or the last page is
  one click even with thousands of pages. The list is TRULY server-paginated (only `pageSize` rows fetched &
  rendered, `pageSize` capped ≤ 100), so it scales to large datasets without client-side slicing or
  virtualization.
- **useSearchParams** requires a `<Suspense>` boundary → the page wraps `InvoiceListView` in Suspense.

## Tests

- `invoice-query.test.ts` (whitelist/clamp/defaults/serialize), `invoice-service.test.ts` (normalize shapes + fetch),
  `app/api/invoices/route.test.ts` (401 no session, success, upstream 401→401, 5xx→503),
  `bff-error.test.ts` (status-mapping table: 401/403→SESSION_EXPIRED, 4xx passthrough, 5xx/network→503),
  `format.test.ts`, `invoice-list-view.test.tsx` (loading/error/empty/data + filter uses `replace` not `push`).
- Gap: E2E across the browser/device matrix = Phase 4.
