import type { InvoiceStatus } from "@/constants/app-constants";

const NEUTRAL_STYLE = "bg-zinc-100 text-zinc-700 ring-zinc-600/10 before:bg-zinc-400";

// Exhaustive map keyed by the concrete status UNION (not `string`): adding a value
// to INVOICE_STATUSES without a color here is a COMPILE error — the colors can't
// drift from the enum.
const STATUS_STYLES: Record<InvoiceStatus, string> = {
  Due: "bg-blue-50 text-blue-700 ring-blue-600/15 before:bg-blue-500",
  Overdue: "bg-red-50 text-red-700 ring-red-600/15 before:bg-red-500",
  Paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 before:bg-emerald-500",
  Cancelled: NEUTRAL_STYLE,
  Rejected: "bg-amber-50 text-amber-800 ring-amber-600/15 before:bg-amber-500",
};

/**
 * Colored pill for an invoice status. `""` (no recognised status) renders as "—"
 * with a neutral style; a known status gets its color.
 */
export function StatusBadge({ status }: { status: InvoiceStatus | "" }) {
  const style = status ? STATUS_STYLES[status] : NEUTRAL_STYLE;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset before:size-1.5 before:rounded-full ${style}`}
    >
      {status || "—"}
    </span>
  );
}
