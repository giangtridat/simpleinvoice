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
