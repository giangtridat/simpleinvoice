# Memory: Notifications (Toasts) + Global API-error handling

- **Status:** Implemented. Cross-cutting UI utility used by every screen.

## What it does

Global toast notifications (top-right, stacked). Every failed BFF query/mutation
is surfaced automatically; success toasts are available for future mutations
(e.g. create-invoice "Invoice created").

## Key files

- `src/hooks/use-toast-store.ts` — zustand store (`useToastStore`) + imperative
  helpers `notifyError`/`notifySuccess` for NON-React callers (the react-query
  cache handlers run outside the component tree). This is the project's first real
  zustand usage (UI state only — never tokens).
- `src/components/organisms/toast-container.tsx` — the host; mounted once in
  `app/providers.tsx` (inside `QueryClientProvider`). Fixed **bottom**-right
  (bottom-center on mobile) so it never overlaps the top header/Sign-out. The
  wrapper is a plain `role="region"` (NOT a live region); EACH toast is its own
  live region — error = `role="alert"` (assertive), success/info = `role="status"`
  (polite) — so an assertive toast is never nested in a polite region (avoids the
  double-announce). Auto-dismiss **pauses on hover/focus** (WCAG 2.2.1). Store caps
  at 4 toasts (drop-oldest).
- `src/app/providers.tsx` — `handleApiError` wired to BOTH `QueryCache` and
  `MutationCache` `onError`.

## How the global handler behaves (important)

`handleApiError(error, meta)` (meta = the query/mutation's react-query `meta`):

- **401 → redirect to `/login`, NO toast** (the redirect is the feedback; guarded
  so it doesn't loop while already on `/login`). See [[authentication]] / L9.
- **opted-out via `meta: SUPPRESS_ERROR_TOAST` → NO toast** (the screen shows its
  own inline error). See the de-dup note below.
- **otherwise → an error toast** with `parseBffError(error).message`, i.e. the
  safe, code-mapped copy from `message-constants.ts` (500/5xx → the "A system error
  occurred… contact support" message; 429 → rate-limit copy; etc.). So per-code
  messaging is centralized — to change what a code says, edit `ERROR_MESSAGES`,
  not the toast.

## Traps / decisions

- **De-dup:** `addToast` ignores an identical active `message+variant` so a
  refetch failing twice doesn't stack duplicate toasts.
- **No double-surface:** a screen with an inline error+Retry opts out of the toast
  via `meta: SUPPRESS_ERROR_TOAST` (`libs/query-meta.ts`). Currently opted out:
  invoice-list query, profile query, login mutation. A NEW query/mutation that
  renders its own inline error should add the same `meta`; one with no inline
  error handling omits it and gets the toast for free. This is the react-query
  idiom (`query.meta` / `mutation.meta` read in the cache `onError`).
- **Login invalid-credentials (401):** handled inline by the login form; the
  global 401 path just no-ops the redirect (already on `/login`) and shows no
  toast — no duplicate (and the mutation is opted out anyway).
- Toast copy still obeys the security rule: messages come from the registry, stay
  generic (no upstream leak / user enumeration).

## Tests

- `use-toast-store.test.ts` (add/dedup/dismiss/duration), `toast-container.test.tsx`
  (role=alert, dismiss, auto-dismiss, timer cleanup, pause-on-hover, stacking),
  `providers.test.tsx` (401→redirect no toast; 500/429/non-axios→toast; meta
  suppress). **Integration tests** in `providers.test.tsx` render `<Providers>`
  around a failing `useQuery`/`useMutation` to prove `query.meta`/`mutation.meta`
  actually reach `handleApiError` through the cache wiring (the one seam unit
  tests can't catch).
