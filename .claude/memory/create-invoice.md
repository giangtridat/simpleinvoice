# Memory: Create Invoice (Phase 3)

- **Status:** Implemented (Phase 3) and **end-to-end create CONFIRMED against the
  live sandbox (201)** with the full form payload (bank + address + item).
- **Docs:** `docs/features/create-invoice.md`

## What it does

Authenticated single-line-item invoice creation. Browser posts the flat form
shape to BFF `POST /api/invoices`; the server validates every field, generates
the invoice identifiers server-side, builds the nested upstream payload, and
posts it synchronously to the invoice-service. Only the two identifiers
(`invoiceNumber`, `invoiceReference`) come back to the browser — never the raw
upstream invoice.

## Key files

- `src/app/invoices/create/page.tsx` — server component: `getSession` → redirect if none → `DashboardLayout` + `<InvoiceCreateForm/>`.
- `src/components/organisms/invoice-create-form.tsx` — the ORCHESTRATOR (client): owns field state, validation, submit flow (validate → focus first error → `mutateAsync` → invalidate `invoiceKeys.all` → success toast → `router.push('/invoices')`); double-submit guarded; sticky Cancel/Create bar. It composes four presentational sections and passes `{values, errors, onFieldChange}` (shared `InvoiceFormSectionProps`) to each.
- `src/components/organisms/invoice-create/` — the four section slices + shared frame: `form-section.tsx` (the `FormSection` card wrapper + `InvoiceFormSectionProps`), `invoice-details-section.tsx`, `customer-billing-section.tsx`, `bank-account-section.tsx`, `line-item-section.tsx` (computes the live line total from `values`). Sections are controlled/stateless — all state lives in the orchestrator. Field `id`s/labels are unchanged, so `FIELD_ORDER`/`focusFirstError` (still in the orchestrator) and the tests keep working.
- `src/page-actions/invoice-create-actions.ts` — `createInvoiceRequest` (`bffApiClient.post(BFF_API_ROUTES.INVOICES, input)`) + `useCreateInvoiceMutation` (carries `meta: SUPPRESS_ERROR_TOAST` so the form shows field errors itself instead of the global toast).
- `src/app/api/invoices/route.ts` — BFF `POST`: `isSameOrigin` (CSRF) → `getSession` → `request.json` → `validateCreateInvoiceInput` → `normalizeCreateInvoiceInput` → `callWithSession(createInvoice)` → `logger.audit("INVOICE_CREATED", {userId, organisationId, invoiceNumber, invoiceReference})` → `jsonNoStore(result, 200)`. Errors via `bffErrorResponse`; validation failures → `VALIDATION_FAILED` + per-field `fields`.
- `src/constants/invoice-field-constants.ts` — **SINGLE SOURCE OF TRUTH** for the 22 fields: `CREATE_INVOICE_FIELDS` (order + label + required) drives the `CreateInvoiceField` type, `CreateInvoiceInput` (= `Record<CreateInvoiceField, string>` in shared/invoice.ts), `CREATE_INVOICE_REQUIRED_FIELDS` (validation), `CREATE_INVOICE_FIELD_ORDER` (focus), and `CREATE_INVOICE_FIELD_LABELS` (message builders). Adding a field here updates all of them — kills the L16 4-parallel-list drift.
- `src/helpers/invoice-create.ts` — pure `normalizeCreateInvoiceInput` (trims every field, uppercases country), `validateCreateInvoiceInput`, `generateInvoiceIdentifiers(now, uuid)`, `buildCreateInvoicePayload`, plus input formatters `sanitizeSortCodeInput`/`formatSortCodeInput`/`formatAccountNumberInput`.
- `src/libs/services/invoice-service.ts` — `createInvoice` (server-only): generates identifiers, `buildCreateInvoicePayload`, POST with `buildUpstreamAuthHeaders` + `Operation-Mode: SYNC` + `Content-Type`, returns only the identifiers.
- `src/shared/invoice.ts` — `CreateInvoiceInput` (all-string form shape), `CreateInvoiceResult`, `UpstreamInvoicePayload` (typed nested body; tuple types pin ONE invoice / ONE item / ONE address).

## Upstream API (confirmed by probing)

- **Endpoint:** `POST {API}/invoice-service/1.0.0/invoices`.
- **Headers:** `Authorization: Bearer <access_token>` + `org-token: <membership token>` + `Operation-Mode: SYNC` + `Content-Type: application/json`.
- **Body:** `{ invoices: [ { bankAccount, customer{ firstName,lastName, contact{email,mobileNumber}, addresses[] }, documents[], invoiceReference, invoiceNumber, currency, invoiceDate, dueDate, description, customFields[], extensions[], items[ { itemReference, description, quantity, rate, itemName, itemUOM, customFields[], extensions[] } ] } ] }`.
- **Minimal accepted body** (previously → 201): customer name + contact, currency, invoiceDate, dueDate, ONE item (name/desc/quantity/rate/UOM). `bankAccount` and `addresses` are OPTIONAL upstream.
- Dates are `YYYY-MM-DD` strings. `quantity`/`rate` are NUMBERS in the payload (the form holds them as strings → `normalizeCreateInvoiceInput` keeps strings, `buildCreateInvoicePayload` coerces to number).

## Traps / decisions

- ⚠️ **Identifiers are generated SERVER-SIDE, never from the client.** `generateInvoiceIdentifiers(now=Date.now(), uuid=crypto.randomUUID())` → `invoiceNumber = "INV-<now>-<12 hex>"`, `invoiceReference = "#<now>-<12 hex>"` (~30/27 chars). Params are injectable so the unit test is deterministic. Never trust a client-supplied invoice number (uniqueness + tamper).
- 🚨 **UPSTREAM CAPS `invoiceNumber`/`invoiceReference` AT 50 CHARS** (`INVOICE_CREATE_LIMITS.IDENTIFIER`). An over-length value returns a **MISLEADING `500 "Connection to Database Error"`** (not a 400), which our BFF maps to `UPSTREAM_UNAVAILABLE` (503) — looking exactly like a sandbox outage. The original format `INV-<ts>-<full uuid>` = **54 chars** → always 500. Sandbox-bisected: 49→201, 51→500. `itemReference` has a larger/looser column (a 59-char value was accepted). The generator now uses 12 hex of entropy + `.slice(0, 50)` as a hard guard; a regression test asserts both ids stay ≤ 50. See [[lessons-learned]] L18.
- ⚠️ **`itemUOM` whitelist is `INVOICE_ITEM_UOMS = ["EA","HOUR","DAY","KG"]`** (form default `"EA"`). `currency` whitelist is `INVOICE_CURRENCIES = ["GBP","USD","EUR","SGD","AUD"]`. Both are validated server-side against these constants; the dropdowns render from the same source. UOM did NOT affect the upstream outcome in probing (all values 500'd during the DB outage).
- **The FORM requires bank account + billing address**, although the upstream treats them optional. This is a deliberate banking-grade completeness choice — revisit with the developer if a lighter form is wanted. If relaxed: make the fields optional in BOTH `validateCreateInvoiceInput` (server) and the form, and let `buildCreateInvoicePayload` omit empty `bankAccount`/`addresses`.
- **Validation copy is PER-FIELD, PER-ERROR-TYPE** (message-constants). Required → `requiredFieldMessage(field)` = "<Label> is required." (labels in `CREATE_INVOICE_FIELD_LABELS`); too-long → `textTooLongMessage(field)` = "<Label> is too long."; amounts → field-specific `QUANTITY_POSITIVE`/`QUANTITY_TOO_LARGE`/`RATE_POSITIVE`/`RATE_TOO_LARGE`; formats → `EMAIL_INVALID`/`MOBILE_INVALID`/`CURRENCY_INVALID`/`UOM_INVALID`/`COUNTRY_CODE_INVALID`/`DATE_INVALID`; `dueDate < invoiceDate` → `DUE_BEFORE_INVOICE`. The old generic `AMOUNT_*` were removed; `REQUIRED`/`TEXT_TOO_LONG` remain only as fallbacks for unknown keys. Keep messages generic (no upstream detail).
- **POST create is rate-limited per user** (`invoiceCreateRateLimiter`, 30/min per `userId`, global 600/min) — a SEPARATE limiter instance from login (they don't share a quota; `rate-limit.ts` is now a `createSlidingWindowRateLimiter` factory). The create limiter does NOT reset on success (the action itself is throttled). Exceed → 429 `RATE_LIMITED` + `Retry-After`, audited as `INVOICE_CREATE_RATE_LIMITED`.
- **Amounts reject hex/exponential/over-precise BEFORE `Number()`**: quantity `QUANTITY_PATTERN` (≤3 dp), rate `MONEY_PATTERN` (≤2 dp). Validation + payload use the SAME `Number()`, so they can't diverge, but `"0x10"`/`"1e3"`/`"1.999"` are now rejected (`QUANTITY_INVALID`/`RATE_INVALID`) instead of silently coerced.
- **Values are trimmed before send**: the form runs `normalizeCreateInvoiceInput(values)` on submit (trims every field, e.g. `"Archie  "`→`"Archie"`, uppercases country) and reflects it in the fields; the server re-normalizes (defense in depth). Sandbox-confirmed upstream stores the trimmed value.
- **No inline magic values**: `Operation-Mode`/`SYNC` (`api-constants`), `addressType` `BILLING` (`INVOICE_ADDRESS_TYPE_BILLING`), field maxLengths (`INVOICE_CREATE_LIMITS.SORT_CODE_MAX/ACCOUNT_NUMBER_MAX/COUNTRY_CODE`), default currency/UOM (`INVOICE_CURRENCIES[0]`/`INVOICE_ITEM_UOMS[0]`).
- **Bank fields are format-guarded both ways.** Sort code must match `SORT_CODE_PATTERN` (`NN-NN-NN`) → `SORT_CODE_INVALID`; account number must match `ACCOUNT_NUMBER_PATTERN` (6–18 digits) → `ACCOUNT_NUMBER_INVALID`. The inputs live-format: account number strips non-digits on change (NO `maxLength` — the browser would count pasted separators and truncate real digits; the formatter clamps to 18 after stripping); the **sort code auto-inserts the `-` separators AS YOU TYPE** (`formatSortCodeInput` on change, max 6 digits → `NN-NN-NN`). Because formatting-every-keystroke would snap the caret to the end, `bank-account-section.tsx`'s `handleSortCodeChange` restores the caret: it counts digits before the caret, then repositions after the same digit in the grouped value via `requestAnimationFrame` (after React commits, using `event.target` — no ref forwarding needed). There is NO onBlur handler (so a blur can't clear a shown error — the earlier onBlur approach was reverted per user's "dash must auto-add while typing"). Client formatting is UX; server validation is the real gate. The registry field ORDER matches DOM order so focus-first-invalid lands on the topmost invalid field.
- ⚠️ **The create rate-limit key + audit use `session.userId`, which now FAILS CLOSED**: `buildSessionFromAccessToken` throws if the profile has no `userId` (was tolerated as `""`), so a blank identity can't collapse all users onto one `create:` bucket or write empty audit rows. See [[lessons-learned]] L21. Sandbox accepts these formats (e.g. `09-02-03` / 8–9 digit numbers → 201).
- **On a blocked submit the form scrolls to the top** (`revealErrors`: `window.scrollTo` top, then `focus({preventScroll:true})` on the first invalid field so focus doesn't fight the scroll) and shows a top-of-form summary Alert (`VALIDATION_MESSAGES.FORM_HAS_ERRORS`, `role="alert"`). Same reveal runs for a server error (the Alert shows `parseBffError().message`). `window.scrollTo` is stubbed in `vitest.setup.ts` (guarded by `typeof window` — node-env suites run the setup too).
- **CSRF via same-origin** (`isSameOrigin`) runs BEFORE `getSession` — a cross-origin POST is rejected 403 without touching the session. Mirrors the checklist.
- **Audit logs a NON-PII id** (`userId` + `organisationId` + the two identifiers), never the customer name/email — see [[lessons-learned]] L14.
- **Server-side re-validation is authoritative**; the form's client validation is UX only (focus-first-error). Both call the SAME `validateCreateInvoiceInput`.
- ⚠️ **Required marker (`*`) sits OUTSIDE `<label>`** in the `Label` atom, so the accessible name is exactly the field text and `getByLabelText(..., {exact:true})` works — see [[lessons-learned]] L17.
- **Success path (ordering matters)**: on a resolved `mutateAsync`, the form shows the toast + `router.push('/invoices')` FIRST, then `void queryClient.invalidateQueries(invoiceKeys.all)` as fire-and-forget. Do NOT `await` the invalidate before confirming success — a rejected refetch would drop into the catch and misreport a REAL create as an error (with the button stuck disabled). See [[lessons-learned]] L20. Double-submit is blocked three ways: a synchronous `isSubmittingRef` latch (set before `await`), `mutation.isPending`, and the disabled button.
- ⚠️ **Upstream signals create failure by HTTP STATUS, not a 2xx-with-failure envelope** (sandbox-verified: bad currency → 400 `{errors:[{code,message}]}`; success → 201 `{data:[invoice]}`). So a 2xx genuinely means created — the app returns the identifiers it sent (upstream echoes them). Duplicate `invoiceNumber` is NOT rejected upstream (returns 201 again) — uniqueness is our responsibility via `generateInvoiceIdentifiers`.

## Observability

- `bffErrorResponse(error, context)` now **logs the upstream failure server-side**
  (`logger.error "BFF upstream call failed"` with `status` + redacted `upstream`
  body + a `context` label like `"POST /api/invoices"`). So a create 503 prints
  the REAL upstream status/code in the dev terminal — check it first. Routine
  401/403 is not logged (session-expiry noise). See [[lessons-learned]] L19.

## How to diagnose a create 500/503

- A `500 "Connection to Database Error"` from the invoice-service is NOT
  necessarily an outage — it is the generic error the service ALSO returns for a
  length-constraint violation (e.g. an over-50-char `invoiceNumber`). Do NOT
  conclude "sandbox down" from the message text.
- Bisect against the KNOWN-GOOD Appendix-A sample body (`INV<number>` short id,
  `sortCode 09-01-01`, `accountNumber 12345678`): if the reference body returns
  201 but ours returns 500, the fault is in OUR payload — flip fields one at a
  time toward ours to find the culprit. Only if the reference body ALSO 500s is it
  a real outage. (This is how the 50-char identifier bug was found — see L18.)

## Tests

- `helpers/invoice-create.test.ts` — normalize + validate branches + identifier generation + payload builder.
- `app/api/invoices/route.test.ts` (POST cases) — cross-origin 403, no-session 401, invalid JSON → 400 + `fields`, success → identifiers only + non-PII audit, upstream 5xx → 503 no leak.
- `libs/services/invoice-service.test.ts` (`createInvoice`) — one item, server identifiers, SYNC + auth headers.
- `components/organisms/invoice-create-form.test.tsx` — client errors + focus-first, happy submit → post/invalidate/toast/navigate, pending disables submit.
- Gap: E2E happy-path + validation across the browser/device matrix = Phase 4; live-sandbox create pending sandbox recovery.
