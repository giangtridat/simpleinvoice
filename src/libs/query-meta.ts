/**
 * react-query `meta` opt-out for the global error toast.
 *
 * A query/mutation that renders its OWN inline error UI (e.g. the invoice list's
 * "Alert + Retry", the login form's field/banner errors) sets `meta:
 * SUPPRESS_ERROR_TOAST` so the global `handleApiError` handler does NOT also fire
 * a toast — otherwise the same failure is surfaced twice. Screens without inline
 * error handling omit it and get the toast for free.
 */
export const SUPPRESS_ERROR_TOAST = { suppressErrorToast: true } as const;

/** True when a query/mutation opted out of the global error toast (see above). */
export function shouldSuppressErrorToast(meta: unknown): boolean {
  return Boolean((meta as { suppressErrorToast?: boolean } | undefined)?.suppressErrorToast);
}
