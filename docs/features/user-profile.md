# Feature: User Profile

- **Status:** Done
- **Routes / screens:** `/profile` (page) · `GET /api/profile`
- **Memory:** `.claude/memory/user-profile.md`

## Overview

An authenticated page showing the logged-in user's profile — name, mobile number,
customer ID (CIF), account status, last login, email/phone verification, and the
organisations they belong to. The browser calls only `GET /api/profile`; the BFF
reads the server-side session, calls the 101 Digital membership-service, and
returns a **normalized, token-free** profile.

## User flow

1. The user name in the header (top-right) links to `/profile`.
2. A breadcrumb trail (`Invoices / My profile`) sits above the page heading; the
   `Invoices` crumb links back to the dashboard.
3. The page shows an identity card (name, mobile, status) plus account details and
   an organisations list.
4. If the session has expired, the page redirects to `/login` (see below).

## Architecture

- **BFF:** `GET /api/profile` → `getSession()` (defense in depth) →
  `fetchUserProfile` (membership-service `GET /users/me`) → normalized
  `UserProfile`.
- **Service (server-only):** `libs/services/profile-service.ts` attaches
  `Authorization` + `org-token`, then `normalizeUserProfile` maps ONLY safe display
  fields. The raw response also contains the membership `token` (org-token) and
  AML/KYC internals — these are dropped and never reach the browser.
- **Client:** `UserProfileView` runs `useUserProfileQuery` (react-query, 5-minute
  stale time) and renders loading / error / data states.

## Security notes

- The membership **org-token is never exposed** — `normalizeUserProfile` strips it,
  and a unit test asserts the token string never appears in the serialized profile.
- `mobileNumber` and `cif` are the user's own PII: shown only to the authenticated
  owner, never logged, never placed in a URL.
- On an upstream **401/403** the route calls `clearSession()` and returns
  `SESSION_EXPIRED` (401); the client's global handler then redirects to `/login`.
  A transient **5xx** returns 503 and keeps the session (no false logout).
- The proxy already gates `/profile` and `/api/profile` (not public paths).

## How to test

- Unit: `pnpm test` covers normalization (incl. the token-never-exposed assertion),
  the route's auth/error branches, and the view's states.
- Manual: sign in, click your name in the header → the profile renders with your
  sandbox account's details and organisation.
