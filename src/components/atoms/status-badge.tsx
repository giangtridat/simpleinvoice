import type { InvoiceStatus } from "@/constants/app-constants";

const NEUTRAL_STYLE = "bg-zinc-100 text-zinc-700";

// Exhaustive map keyed by the concrete status UNION (not `string`): adding a value
// to INVOICE_STATUSES without a color here is a COMPILE error — the colors can't
// drift from the enum.
const STATUS_STYLES: Record<InvoiceStatus, string> = {
  Due: "bg-blue-100 text-blue-800",
  Overdue: "bg-red-100 text-red-800",
  Paid: "bg-green-100 text-green-800",
  Cancelled: NEUTRAL_STYLE,
  Rejected: "bg-amber-100 text-amber-800",
};

/**
 * Colored pill for an invoice status. `""` (no recognised status) renders as "—"
 * with a neutral style; a known status gets its color.
 */
export function StatusBadge({ status }: { status: InvoiceStatus | "" }) {
  const style = status ? STATUS_STYLES[status] : NEUTRAL_STYLE;
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${style}`}>
      {status || "—"}
    </span>
  );
}
