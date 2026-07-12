# Lessons Learned — recurring mistakes distilled

> Claude **updates this file automatically**: whenever a mistake is blocked by a
> hook, found by the reviewer/pentest agent, or the same kind of error happens a
> second time, Claude MUST add an entry here (using the format below) and follow
> it in all subsequent tasks. This file is loaded into context every session via
> CLAUDE.md.
>
> Entry format:
>
> ```
> ## L<sequence number> — <short name> (YYYY-MM-DD)
> - **Mistake:** what went wrong, and where.
> - **Root cause:** why it happened / why it recurred.
> - **Rule going forward:** a specific, verifiable rule to apply from now on.
> ```
>
> When a rule proves important and general enough, promote it to CLAUDE.md and
> mark the entry here as "→ promoted to CLAUDE.md".

## L1 — Security tooling must be tested against real inputs (2026-07-12)

- **Mistake:** the `secret-scan.sh` private-key pattern was passed to `grep` as a
  positional arg; because it starts with `-`, grep treated it as an option and
  `2>/dev/null` hid the error — the scan silently never checked for private keys.
- **Root cause:** the hook was written but never exercised with a matching input.
- **Rule going forward:** every guard/scan pattern must ship with a proof it
  fires on a positive sample; always pass grep patterns via `-e "$pattern"`; never
  swallow tool stderr in a security check.

## L2 — A comment that claims an enforcement must be backed by real code (2026-07-12)

- **Mistake:** `api-handler.ts` claimed "the server-only import below makes the
  build fail," but no `server-only` import (or package) existed — a false sense
  of a BFF boundary.
- **Root cause:** documentation written ahead of the mechanism it described.
- **Rule going forward:** if a comment asserts a security guarantee, the enforcing
  code must exist and be verified in the same change. Upstream/token code lives in
  a module that imports `server-only`; browser code never imports it.

## L3 — Redact the log message, not only the context (2026-07-12)

- **Mistake:** `logger` redacted `context` values but passed `message` through
  verbatim, so `logger.error(\`...${token}\`)` would leak a token.
- **Rule going forward:** every free-text sink (message and values) runs through
  the same redaction; the JWT/JWE pattern must cover 3–5 segments so a full JWE
  is redacted whole.

## L4 — Guards must cover every tool/param and fail closed (2026-07-12)

- **Mistake:** the PreToolUse guard only matched a few tools and literal
  `.env.local`, so `Grep` on the file, `cat .ENV.LOCAL` (case), `base64 .env.local`,
  and `git push -f` all slipped through; a missing `python3` would fail open.
- **Rule going forward:** read-like guards scan ALL string args across
  Read/Edit/Write/NotebookEdit/Grep/Glob; command matching is case-insensitive and
  covers read/copy/encode/source/exfil tools; the hook exits 2 when it cannot
  evaluate the call (fail closed).

## L5 — Denylists of command names are fail-open; match the RESOURCE, not the verb (2026-07-12)

- **Mistake:** the Bash guard enumerated command names (cat/grep/awk/...), so it
  missed `> .env.local` / `>> .env.local` (WRITE via redirection), `$(<.env.local)`,
  `read < .env.local`, `mapfile`, and unlisted tools (`gawk`, `rev`, `tac`, `xargs`).
  It even allowed OVERWRITING `.env.local`.
- **Root cause:** blocking by verb (command name) can never be exhaustive — shell
  has infinite ways to touch a file.
- **Rule going forward:** guard on the RESOURCE. If a command references a secret
  file path anywhere (including redirection targets and command substitution),
  block it regardless of the command — while not matching property access like
  `process.env`.
- **Refinement (bypass round 2):** a resource-matching regex must still survive
  shell expansion syntax. A trailing word-boundary broke on globs/quotes
  (`.env*`, `.env.?ocal`, `.env."local"`) and `/`/`$` weren't leading boundaries
  (`$PWD/.env.local`). Fix: flag `.env` the moment it appears at a boundary (start,
  whitespace, quote, redirection, pipe, `/`, `$`, `{`, `}`, `,`) with NO trailing
  requirement, so partial/globbed names still match. Verify against a glob + a
  `$VAR/`-prefixed path, not just a plain `cat file`.

## L6 — Whitelisting scan paths lets secrets slip; scan the whole tree (2026-07-12)

- **Mistake:** `secret-scan.sh` scanned an explicit `SCAN_PATHS` list, so a secret
  in a root config file (`*.mjs`, `.prettierrc`, a new root file) was never
  checked. Separately, `cd ... || exit 0` made the scan FAIL-OPEN if the cd failed.
- **Rule going forward:** scan the entire repo (`.`) with exclude-dirs for noise,
  not a whitelist; every security check exits non-zero (fail closed) when it
  cannot run.

## L7 — Rate limiting: untrusted IP + unbounded map defeats the control (2026-07-12)

- **Mistake:** the login rate limiter keyed on the leftmost `X-Forwarded-For`
  value (client-controllable → spoofable to rotate the key) and never evicted map
  entries (unbounded memory → DoS via key rotation).
- **Root cause:** treated a client-supplied header as a trusted identity, and
  assumed keys would be cleaned up by the success path only.
- **Rule going forward:** never trust `X-Forwarded-For` as an identity unless a
  known proxy overwrites it. Pair the per-key limit with a GLOBAL backstop (total
  attempts across all keys) so key rotation can't enable unlimited attempts, and
  bound memory (evict empty keys + hard-cap the map).
- **Refinement:** the global backstop must count only FAILED attempts — undo a
  key's global contribution on successful reset — else a burst of legitimate
  logins exhausts the quota and false-blocks everyone.

## L8 — Two same-named helpers with different error types = a real bug (2026-07-12)

- **Mistake:** both `upstream-client.ts` and `auth-service.ts` had a
  `requireServerEnv`, but one threw a plain `Error` and the other threw
  `UpstreamUnavailableError`. `authenticate()` resolved base URLs via the plain-Error
  one, so a missing `AUTH_BASE_URL` surfaced as `INVALID_CREDENTIALS` (401) instead
  of `UPSTREAM_UNAVAILABLE` (503) — the opposite of the code's own comment. The test
  missed it because it mocked the base-URL getters.
- **Root cause:** duplicated logic drifted in semantics; the mock hid the seam.
- **Rule going forward:** one source of truth for config resolution + its error
  type. When a route branches on `instanceof SomeError`, ensure EVERY path that
  should map to that branch throws that exact type; don't mock away the seam being
  tested.

## L9 — Session expiry must redirect globally AND clear the dead cookie (2026-07-12)

- **Mistake:** the invoice-list query surfaced an upstream `401 SESSION_EXPIRED`
  as an inline "Retry" banner. Retrying a request whose token is already dead just
  re-fails forever. Worse: after adding a global redirect-to-`/login` on 401, the
  BFF still returned SESSION_EXPIRED WITHOUT clearing the session cookie — the JWE
  cookie was still decryptable (its own `exp` hadn't passed, but the UPSTREAM token
  was rejected), so the proxy kept treating the user as authenticated and bounced
  `/login` → `/invoices` → 401 → `/login` … an infinite redirect loop (observed in
  the server log as repeating `/invoices` 200 + `/api/invoices` 401 pairs).
- **Root cause:** two independent expiries — the JWE cookie lifetime vs. the
  upstream token's actual validity — can diverge (revoked/rejected token). Treating
  a 401 as a client-only concern ignored the server-side cookie that the proxy
  trusts.
- **Rule going forward:** on an upstream **401/403** from any BFF data route, the
  route MUST `clearSession()` (see `isUpstreamAuthError`) so the cookie the proxy
  trusts is dropped; only then does the client's global redirect to `/login` stick.
  Handle the redirect once, centrally — react-query `QueryCache`/`MutationCache`
  `onError` in `providers.tsx` (guard `window` + not-already-on-login). Never add a
  per-screen 401 handler (double-fires). A transient upstream **5xx** must NOT
  clear the cookie (don't log users out on an outage). Any new data route inherits
  both behaviors by copying the invoice/profile route's `catch`.
- **Update (refresh added):** the clear-on-401 is now the LAST resort inside
  `callWithSession` — it first tries a refresh-token renewal and only clears if that
  fails. Routes no longer clear directly; they wrap their upstream call in
  `callWithSession`. See L10.

## L10 — On refresh, renew the org token too, not just the access token (2026-07-12)

- **Mistake risk:** a naive refresh flow exchanges the refresh token for a new
  `access_token` and reuses the STORED `orgToken`. But the 101 Digital org token
  (`memberships[0].token`) is a separate JWT with its OWN expiry — reusing a stale
  one means the retried call still 401s, so "silent refresh" silently fails.
- **Root cause:** treating the session as having one expiry when it actually has
  two independent credentials (access token + org token).
- **Rule going forward:** `refreshSession` rebuilds the WHOLE session through the
  same `buildSessionFromAccessToken` path as login — i.e. after refreshing the
  access token it re-calls `/users/me` to fetch a fresh org token. Also: the
  upstream ROTATES the refresh token on every exchange, so always persist the new
  `refresh_token` from the response (fall back to the old one only if omitted), or
  the next refresh uses a dead token.

## L11 — A rotating refresh token REQUIRES single-flight, or concurrent 401s log the user out (2026-07-12)

- **Mistake:** `callWithSession` refreshed inline on a 401 with no de-duplication.
  Because the refresh token rotates (L10), two concurrent authenticated requests
  sharing the same just-expired cookie (two tabs, rapid Prev/Next paging, session
  restore mounting /invoices + /profile) each ran their own refresh with the SAME
  token. The first rotated it; the second's token was now dead → its refresh
  returned null → `clearSession()` → the user was force-logged-out despite a valid
  renewed session existing a millisecond earlier. Found by 3 independent review
  agents (security, correctness, performance) — a strong signal.
- **Root cause:** treating a single-use, rotating credential as if concurrent
  callers could each consume it independently.
- **Rule going forward:** any refresh of a ROTATING token must be single-flight —
  cache the in-flight refresh promise keyed by the token so concurrent callers
  await ONE exchange and all receive the SAME new session (`refreshSessionOnce` in
  `upstream-request.ts`). This collapses N refreshes to 1 and removes the rotation
  race. Caveat: per-process only (like the rate limiter); a multi-instance deploy
  needs a shared coordinator. Test it by driving two concurrent `callWithSession`
  calls and asserting `refreshSession` ran exactly once.

## L12 — Cross-tab auth sync must HARD-navigate, not soft-navigate (2026-07-12)

- **Mistake:** `SessionSync` reacted to a cross-tab login/logout `storage` event by
  calling `router.replace(target) + router.refresh()` (a SOFT navigation). The
  session cookie had just changed in ANOTHER tab, but Next 16's client Router Cache
  can serve the STALE cached version of the target route (e.g. a previously-cached
  `/invoices` that had redirected to `/login`), so the other tab appeared to "not
  update". Reported by the user THREE times.
- **Root cause:** a soft navigation trusts the client Router Cache, which does not
  know the cookie changed out-of-band in a different tab. `router.refresh()` does
  not reliably win the race.
- **Rule going forward:** any navigation triggered by an OUT-OF-BAND session change
  (cross-tab sync, global 401 handler) must be a HARD navigation
  (`window.location.assign(target)`), which re-hits the proxy with the CURRENT
  cookie and always renders the correct page. The global 401 handler already did
  this; `SessionSync.go()` now does too. Verified in-browser: a matching `storage`
  broadcast hard-navigates the other tab; a non-matching value does not.

## L13 — The session cookie/JWE must OUTLIVE the access token, or refresh is dead code (2026-07-12)

- **Mistake:** the JWE `exp` and the cookie `maxAge` were both set to the ACCESS
  token's `expires_in` (1h, hard-capped at 1h). So at normal access-token expiry
  the cookie AND the JWE died at the same instant — the proxy/`openSession`
  dropped the session BEFORE any request could reach `callWithSession` to refresh.
  The entire refresh-token + single-flight machinery (L10/L11) only ever fired on
  an EARLY upstream 401, never on normal expiry. Every user was force-logged-out
  hourly despite holding a valid refresh token. Found by an independent review and
  confirmed against the live sandbox (`expires_in: 3600`, no `refresh_token_expires_in`).
- **Root cause:** conflating two independent clocks — the short access-token
  lifetime vs. the longer session/refresh lifetime.
- **Rule going forward:** the cookie `maxAge` and JWE `exp` = a SESSION lifetime
  (`SESSION_MAX_AGE_SECONDS`, a sliding idle timeout), DECOUPLED from the access
  token's `expires_in`. The access-token expiry lives only as the `expiresAt`
  claim (informational / for optional proactive refresh); `openSession` must still
  return a session whose `expiresAt` is in the past so `callWithSession` gets the
  chance to refresh. Regression guard: a test that seals with a past `expiresAt`
  and asserts `openSession` returns the session (not null).

## L14 — Audit logs must use a non-PII id, not the user's name/phone (2026-07-12)

- **Mistake:** `logger.audit("LOGIN_SUCCESS", { userName })` logged a person's name
  at info level. The redaction covers tokens/emails/`+`-prefixed phones, but NOT
  names, NOT the `userName` key, and NOT a bare (no `+`) phone number — and the
  101 Digital login username IS a bare phone number, which `extractUserName` uses
  as the fallback when the profile has no name. So real PII landed in logs
  (checklist §6).
- **Rule going forward:** audit-log a stable NON-PII identifier (`userId` UUID +
  `organisationId`), never the display name or anything derived from the username.
  Don't rely on the value-redactor to catch PII you chose to log. Regression guard:
  assert the LOGIN_SUCCESS audit context contains userId/organisationId and does
  NOT contain the name.

## L15 — Defensive envelope parsing must CHECK before it UNWRAPS (2026-07-12)

- **Mistake:** `normalizeInvoiceList` did `const body = asRecord(root.data ?? data)` and
  THEN looked for `body.invoices`/`body.data`. For the single-level `{data:[…],paging}`
  envelope (the repo's OWN `PaginatedResponse` shape), `root.data` is the array, so
  `body` became the array, `body.invoices` was undefined, and the list silently
  normalized to EMPTY with `total:0` — no error, no toast. The `Array.isArray(body.data)`
  branch only ever fired for the rare double-nested `{data:{data:[…]}}`, so the case that
  looked handled was dead. Found by an independent review; the branch was untested (L8).
- **Root cause:** unwrapping one `.data` level unconditionally destroys the information
  needed to detect that `.data` WAS the payload.
- **Rule going forward:** in a tolerant normalizer, test each candidate shape against the
  ROOT before unwrapping (`Array.isArray(root.data)` before descending into it), and add a
  test for EVERY envelope the code claims to accept — including the one the project's own
  types describe. A "defensive" parser that silently returns empty is worse than a throw.

## L16 — A new list param needs updating THREE serializers, not one (2026-07-12)

- **Mistake:** the date-range filter (`fromDate`/`toDate`) was added to `toBrowserQuery`
  (URL state) and `toUpstreamSearchParams` (server→upstream) but NOT to `toRequestParams`
  in `page-actions/invoice-list-actions.ts` (browser→BFF axios params). Axios builds
  the query only from that object (it does NOT read window.location), so the browser
  never sent the dates: the URL showed the filter "applied", react-query refetched (the
  dates are in the cache key), but the BFF got no date params → the list came back
  UNFILTERED. Silent wrong data. The unit tests missed it because they mocked
  `useInvoiceListQuery` and only tested the URL/upstream serializers — the browser→BFF
  seam (`toRequestParams`) had zero coverage (L8 again).
- **Rule going forward:** an invoice-list param lives in THREE places that must stay in
  sync — `toBrowserQuery` (URL), `toRequestParams` (browser→BFF request), and
  `toUpstreamSearchParams` (BFF→upstream). Adding one means editing all three, and
  `invoice-list-actions.test.ts` must assert the outgoing request includes it (don't
  mock the seam away).

## L17 — A required-marker inside `<label>` pollutes the accessible name and breaks `getByLabelText` (2026-07-12)

- **Mistake:** the shared `Label` atom rendered the required `*` marker INSIDE the
  `<label>` element. `<label>`'s text content became `"Invoice description*"`, so
  the control's accessible name was `"Invoice description*"` — and
  `getByLabelText("Invoice description", { exact: true })` in the create-invoice
  form tests could not find the field (3 tests failed). testing-library does NOT
  strip `aria-hidden` text when computing the label for matching.
- **Root cause:** decorative content placed inside the element that provides the
  accessible name. Visual markup and the accessible name were conflated.
- **Rule going forward:** keep decorative/required markers OUTSIDE the `<label>`
  (a sibling `<span aria-hidden="true">*</span>`), so the label's accessible name
  is exactly the field text. The input owns `aria-required`, so screen readers
  still announce the required state. When a `getByLabelText(..., { exact: true })`
  unexpectedly fails, check the label's real `textContent` for injected decorative
  characters before touching the test — the defect is usually in the component's
  a11y, not the query.

## L18 — A misleading upstream 500 can hide OUR bug; a mapped 503 is not proof of an outage (2026-07-12)

- **Mistake:** `generateInvoiceIdentifiers` built `INV-<Date.now()>-<uuid>`
  (invoiceNumber = 54 chars) and `#<Date.now()>-<uuid>` (invoiceReference = 51
  chars). The upstream `invoiceNumber`/`invoiceReference` columns cap at **50
  chars**, and an over-length value surfaces as a **misleading `500 "Internal
  Server Error due to Connection to Database Error"`** — NOT a 400. Our BFF
  correctly collapses upstream 5xx → `UPSTREAM_UNAVAILABLE` (503), so every real
  create silently failed with what looked like a sandbox outage. I initially
  MIS-diagnosed it as a transient sandbox DB outage (a minimal body was 500ing
  too — but that was a genuine, separate outage WINDOW that had since recovered).
- **Root cause:** (a) a server-generated value whose length was never bounded to
  the upstream's real constraint; (b) trusting an upstream error MESSAGE at face
  value — a 500 "database error" was actually a length-validation failure.
- **Rule going forward:** never trust the TEXT of an upstream 5xx to mean what it
  says. When a create/write consistently 5xxs, bisect the payload against a
  KNOWN-GOOD reference body (here: the Appendix-A sample) field-by-field before
  concluding "their outage" — a field-value that flips 201→500 is OUR bug. Bound
  every server-generated identifier to the upstream column limit
  (`INVOICE_CREATE_LIMITS.IDENTIFIER = 50`, enforced with `.slice`), and ship a
  regression test asserting the generated ids stay within it. Prove an "outage"
  claim by showing the SAME body that fails also fails as the reference body —
  otherwise assume the payload is at fault.

## L19 — Map upstream errors safely for the CLIENT, but LOG the real cause for the server (2026-07-13)

- **Mistake:** `bffErrorResponse` collapsed every upstream failure to a safe,
  generic client message (`UPSTREAM_UNAVAILABLE`/503) but logged NOTHING
  server-side. So when create-invoice repeatedly 503'd, the developer's terminal
  showed only `POST /api/invoices 503` — the actual upstream status/body (the
  50-char DB-error from L18) was invisible, and every debugging round required a
  manual sandbox probe to recover what the server already knew.
- **Root cause:** treating the error boundary as purely a client-response mapper;
  the diagnostic information was discarded at the one place it was available.
- **Rule going forward:** at the BFF error boundary, do BOTH — return the generic
  mapped message to the client (never leak upstream text) AND `logger.error` the
  upstream `status` + `data` (redacted) + a `context` label server-side. Routine
  401/403 (session expiry) stays unlogged to avoid noise; 5xx/network/unexpected
  4xx are logged. A safe client response and a silent server are not the same
  thing — the server must remain diagnosable.

## L20 — Never gate the success UI on post-success side effects (2026-07-13)

- **Mistake:** the create-invoice form did `await mutateAsync()` then
  `await queryClient.invalidateQueries()` BEFORE showing the success toast /
  navigating, all inside one `try`. If the invalidation (or any post-success step)
  rejected, control fell into the `catch`, which rendered a create FAILURE banner
  and left the submit button stuck disabled — for an invoice that WAS actually
  created. A real write reported as an error.
- **Root cause:** conflating "did the write succeed?" with "did the follow-up
  bookkeeping succeed?" in a single try/catch, and awaiting the bookkeeping before
  confirming success.
- **Rule going forward:** once the mutation resolves, treat the operation as
  succeeded: show confirmation + navigate FIRST, then run refetch/invalidation as
  fire-and-forget (`void queryClient.invalidateQueries(...)`), never awaited ahead
  of the success UI. The `catch` must cover ONLY the mutation itself (return early
  from it). Pair the async guard with a synchronous in-flight ref (set before the
  first `await`) so a same-tick double submit can't fire two writes.

## L21 — An identity used as a rate-limit key or audit id must FAIL CLOSED on empty (2026-07-13)

- **Mistake:** `buildSessionFromAccessToken` threw on a missing org token but
  TOLERATED a missing `userId` (`extractUserId` → `""`). When the create route
  later keyed its per-user rate limit on `create:${session.userId}` and audited
  with that id, an empty `userId` would collapse EVERY such user onto one shared
  bucket (cross-user throttle/DoS) and write useless audit rows. Found by an
  independent review of the just-added rate limit.
- **Root cause:** a value that is merely informational in one place (display) is
  security-relevant in another (a limiter key / an audit subject); tolerating it
  empty is safe for the former but not the latter.
- **Rule going forward:** any field used as a rate-limit key, an audit subject, or
  an authorization decision must be non-empty by construction — validate it at the
  session-build boundary and throw (fail closed) if absent, exactly like the org
  token. Never let a blank identity flow into a keyed control. Regression guard: a
  test that a profile with a valid org token but no `userId` is rejected.

## L22 — Playwright selectors: name is a SUBSTRING, and defaults are OMITTED from the URL (2026-07-13)

- **Mistake:** the first-cut authenticated E2E specs had several deterministic
  failures found only by an independent static review (they were never run with
  creds): (a) `getByRole("heading", { name: "Invoices" })` matched THREE headings
  ("Invoices", "Filter invoices", "All invoices") — Playwright's `name` is a
  case-insensitive SUBSTRING, not exact — a strict-mode violation that killed the
  login helper and every authenticated test; (b) `getByRole("link", { name:
  "Create invoice" })` matched both the nav link and the page CTA on desktop/tablet;
  (c) a sort test asserted `ordering=` in the URL, but `toBrowserQuery` OMITS any
  value equal to the default, so a first sort of a non-active column produced only
  `sortBy=DUE_DATE` (no `ordering`); (d) a "survives refresh" test asserted the
  OPPOSITE of the app's deliberate reload-clears-filters behavior; (e) a header
  locator that doesn't exist on the mobile projects (table is `hidden md:block`).
- **Root cause:** writing E2E against assumptions instead of the components +
  URL-serialization rules, and being unable to run the authenticated suite locally
  (no creds) so nothing caught it.
- **Rule going forward:** for Playwright, use `{ exact: true }` (or `level`) for
  headings/labels that are substrings of others; SCOPE ambiguous names to a
  landmark/region (`getByRole("region", { name }).getBy…`); when asserting URL
  state, remember default-valued params are stripped — assert only non-default
  values (toggle to a non-default first); assert behavior the component actually
  implements (reload CLEARS filters here); and skip viewport-specific controls on
  the projects where they're hidden. When the authenticated suite can't be run,
  get an independent static review of every selector against the components, and
  keep the negative/abnormal cases at the unit layer where they DO run.

## L23 — Cross-browser E2E needs a PROD build over HTTPS, and some flakes are engine truth (2026-07-13)

- **Mistake:** the E2E ran against `pnpm dev` over http. Result: WebKit/mobile
  interacted before hydration (the dev server compiles on demand → the page loaded
  with no CSS/JS attached, so `selectOption`/`fill` changed values but no React
  handler fired → the URL never updated). Switching to a prod build surfaced a
  SECOND issue: the session cookie is `Secure` in production, and **WebKit will not
  send a `Secure` cookie over `http://localhost`** → auth silently lost on
  Safari/iOS projects. Neither is an app bug; both are test-environment artifacts.
- **Root cause:** treating `next dev` + http as an adequate E2E target for a
  cross-engine matrix. Dev-mode on-demand compilation and http-vs-Secure-cookie
  semantics differ per engine.
- **Rule going forward:** run the full E2E matrix against a **production build
  served over HTTPS** (a custom `next({dev:false})` HTTPS server with a throwaway
  self-signed cert — `next start` has no HTTPS flag; middleware still runs via
  `getRequestHandler`). Set `use.ignoreHTTPSErrors` + `webServer.ignoreHTTPSErrors`.
  Cap `workers` (one server backs the whole matrix) and add `retries` for
  load-timing flakes. Authenticate ONCE into a `storageState` (don't log in per
  test — it hammers a single shared sandbox user and races token issuance).
  Accept a FEW documented, engine-specific `test.skip`s where the browser genuinely
  differs under automation (Firefox omits `PerformanceNavigationTiming.type ===
  "reload"`; WebKit doesn't propagate cross-page `storage` events) — verify those
  behaviors at the unit layer instead, and note the residual real-browser risk.
- **Also:** an E2E named "expired session" that only clears the cookie tests the
  logged-OUT path, not a live mid-session 401→refresh→clear. Cover that seam with a
  route/`callWithSession` INTEGRATION test using the REAL refresh (mock only the
  HTTP boundary) — the mocked-seam links (L8/L16) don't prove it end-to-end.
