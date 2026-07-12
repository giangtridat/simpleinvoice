# Memory: User Profile (Phase 2)

- **Status:** Implemented. Shows the logged-in user's profile at `/profile`.
- **Docs:** `docs/features/user-profile.md`

## What it does

Authenticated profile page. BFF `GET /api/profile` reads the session, calls the
upstream `GET /membership-service/1.0.0/users/me`, and returns a normalized,
**token-free** `UserProfile` (name, mobile, CIF, status, last login, email/phone
verified flags, and the list of organisation memberships). Header shows the user
name as a link to `/profile`.

## Key files

- `src/app/api/profile/route.ts` — BFF GET (getSession → fetch → normalize;
  catch → `clearSession()` on upstream 401/403, else `bffErrorResponse`).
- `src/libs/services/profile-service.ts` (server-only) — `fetchUserProfile` +
  `normalizeUserProfile` (defensive parse; **strips membership `token`**).
- `src/shared/user.ts` — `UserProfile`, `MembershipSummary` (NO token field).
- `src/page-actions/profile-actions.ts` — `profileKeys` + `useUserProfileQuery` (staleTime 5m).
- UI: `organisms/user-profile-view.tsx` (client: loading/error/data + profile card).
- `src/app/profile/page.tsx` — server component (getSession → redirect if null → Suspense).

## Traps / decisions

- ⚠️ **The raw `users/me` response carries the membership `token` (the org-token)**
  plus AML/KYC/credit internals. `normalizeUserProfile` maps ONLY safe display
  fields — the token never leaves the service module. There is a test asserting the
  token string never appears in the serialized `UserProfile`. NEVER add a token
  field to `shared/user.ts`.
- **Verification flags** (`emailVerified`/`phoneVerified`) live in
  `listCustomFields` as `{customKey, customValue:"true"|"false"}` strings, not
  booleans — parsed via `readCustomFlag`.
- **Response shape** tolerant of `{data:{…}}` or a flat body (same defensive
  pattern as invoice-service). Confirmed against the live sandbox (James Vand).
- **Session-expiry / redirect-loop:** the route clears the cookie on upstream
  401/403 exactly like the invoice route — see [[invoice-list]] and lessons L9.
- `mobileNumber` and `cif` are the user's own PII; shown only to the authenticated
  owner and never logged.

## Tests

- `profile-service.test.ts` (normalize maps fields, parses flags, **token never
  exposed**, derives fullName, flat/garbage shapes, fetch uses auth headers),
  `app/api/profile/route.test.ts` (401 no session, success, upstream 401→clear
  cookie, 5xx→keep cookie), `user-profile-view.test.tsx` (loading/error/data).
