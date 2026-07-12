# Feature: Create Invoice

- **Status:** Done (Phase 3). End-to-end create verified against the live sandbox (201).
- **Routes / screens:** `/invoices/create` (page) · `POST /api/invoices`
- **Memory:** `.claude/memory/create-invoice.md`

## Overview

A form to create a single-line-item invoice. The browser posts a flat form
payload to `POST /api/invoices`; the BFF validates every field on the server,
generates the invoice identifiers server-side, builds the nested upstream
payload, and posts it synchronously to the 101 Digital invoice-service with the
server-side token. Only the resulting identifiers return to the browser.

## User flow

1. From `/invoices` the user opens **Create invoice** (`/invoices/create`).
2. They fill four sections: **Invoice details** (currency, invoice date, due
   date, description), **Customer & billing address** (name, email, mobile,
   address), **Bank account** (account name/number, sort code, optional bank id),
   and **one line item** (name, description, quantity, rate, unit of measure) with
   a live line total.
3. On submit the form validates client-side, focuses the first invalid field, and
   (if valid) posts to the BFF. Success shows a toast, refreshes the list, and
   navigates back to `/invoices`. The submit button is disabled while pending
   (double-submit guard).

## Architecture

- **Page:** `app/invoices/create/page.tsx` (server component) — `getSession()` →
  redirect to `/login` if none → `DashboardLayout` + `InvoiceCreateForm`.
- **Form:** `components/organisms/invoice-create-form.tsx` (client) — validates via
  the shared `validateCreateInvoiceInput`, then `useCreateInvoiceMutation`
  (`meta: SUPPRESS_ERROR_TOAST`, so field errors show inline rather than the global
  toast). On success: invalidate `invoiceKeys.all` → success toast → `router.push('/invoices')`.
- **BFF:** `POST /api/invoices` → `isSameOrigin` (CSRF) → `getSession()` →
  `request.json()` → `validateCreateInvoiceInput` → `normalizeCreateInvoiceInput` →
  `callWithSession(createInvoice)` → non-PII audit event → `jsonNoStore(identifiers, 200)`.
- **Service (server-only):** `libs/services/invoice-service.ts#createInvoice`
  generates the identifiers, builds the nested payload (`buildCreateInvoicePayload`),
  and POSTs with `Authorization` + `org-token` + `Operation-Mode: SYNC`.

## Validation & errors

- **Server is authoritative** (client validation is UX only; both call the same
  `validateCreateInvoiceInput`). Rules: required fields present; `currency` and
  `itemUOM` in their whitelists; `email`/`mobile (E.164)`/`countryCode (ISO-2)`
  formats; **sort code `NN-NN-NN`**; **account number 6–18 digits**; real ISO
  dates; `dueDate ≥ invoiceDate`; `quantity`/`rate` positive and within
  `INVOICE_CREATE_LIMITS`; text length caps.
- **Bank inputs live-format**: the account number accepts digits only; the sort
  code auto-inserts its `-` separators as you type (max 6 digits → `09-01-01`),
  with the caret preserved mid-edit.
- **Whitespace is trimmed** on submit — `"Archie  "` is sent (and stored) as
  `"Archie"`; the server re-trims as defense in depth.
- **Amounts** reject hex/exponential/over-precise input (quantity ≤3 dp, rate ≤2 dp)
  before numeric coercion.
- **Messages are per-field and per-error-type** (message-constants), e.g. "First
  name is required." / "Rate must be greater than 0." / "Invoice description is
  too long." rather than a shared "This field is required." Required and
  too-long copy is built from `CREATE_INVOICE_FIELD_LABELS`; formats and amounts
  have their own constants. All stay generic (no upstream/internal detail).
- **On a blocked submit** (client validation OR a server error) the form scrolls
  to the top and shows a summary Alert (`role="alert"`), then focuses the first
  invalid field — so the error is always visible without hunting for it.
- **Error codes:** invalid input → `VALIDATION_FAILED` (400) with a per-field
  `fields` map; upstream 401/403 → `SESSION_EXPIRED` (401); upstream 5xx/network →
  `UPSTREAM_UNAVAILABLE` (503). Upstream text is never forwarded.

## Security notes

- Tokens never reach the browser; only `{ invoiceNumber, invoiceReference }` is returned.
- **Invoice identifiers are generated server-side** (`INV-<ts>-<12 hex>`, ~30
  chars), never trusted from the client. They are capped at 50 chars because the
  upstream rejects a longer `invoiceNumber`/`invoiceReference` with a misleading
  500 (`INVOICE_CREATE_LIMITS.IDENTIFIER`).
- **CSRF:** the same-origin check runs before the session is read; a cross-origin
  POST is rejected 403.
- **Audit:** `logger.audit("INVOICE_CREATED", …)` records `userId` +
  `organisationId` + the identifiers only — no customer PII.
- **Rate limiting:** `POST /api/invoices` is throttled per user (30/min, global
  600/min) by a limiter independent of login; exceeding it returns `429` with a
  `Retry-After` header.

## How to test

- **Unit:** `helpers/invoice-create.test.ts`, `app/api/invoices/route.test.ts`
  (POST cases), `libs/services/invoice-service.test.ts` (`createInvoice`),
  `components/organisms/invoice-create-form.test.tsx`.
- **Manual (needs sandbox creds in `.env.local`):** log in → `/invoices/create` →
  fill the form → submit → expect a success toast and a redirect to `/invoices`
  with the new invoice present.
- **Note — upstream identifier cap:** the upstream `invoiceNumber`/`invoiceReference`
  columns reject values over 50 chars with a misleading `500 "Connection to
  Database Error"` (mapped by our BFF to a 503). Server-generated identifiers are
  kept ~30 chars for this reason. If a create 500s, bisect the payload against the
  Appendix-A sample before assuming an outage.
