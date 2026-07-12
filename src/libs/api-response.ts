/**
 * JSON response helpers for BFF route handlers.
 *
 * `jsonNoStore` sets `Cache-Control: no-store` so responses carrying user PII
 * (profile: cif/mobile/name; invoices: customer names/amounts; session: name)
 * are never cached by the browser or any intermediary. These handlers are already
 * dynamically rendered (they read the session cookie), but a bank's controls want
 * the header pinned explicitly rather than relying on implicit dynamic behaviour.
 */
export function jsonNoStore(body: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");
  return Response.json(body, { ...init, headers });
}
