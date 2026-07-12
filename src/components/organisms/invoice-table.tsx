import { StatusBadge } from "@/components/atoms/status-badge";
import type { InvoiceOrdering, InvoiceSortField } from "@/constants/app-constants";
import { formatDate, formatMoney } from "@/helpers/format";
import type { Invoice } from "@/shared/invoice";

interface InvoiceTableProps {
  invoices: Invoice[];
  sortBy: InvoiceSortField;
  ordering: InvoiceOrdering;
  onSort: (field: InvoiceSortField) => void;
}

function rowKey(invoice: Invoice, index: number): string {
  return invoice.id || invoice.invoiceNumber || String(index);
}

/** A clickable column header that sorts by `field` and shows the active direction. */
function SortableHeader({
  label,
  field,
  sortBy,
  ordering,
  onSort,
}: {
  label: string;
  field: InvoiceSortField;
} & Pick<InvoiceTableProps, "sortBy" | "ordering" | "onSort">) {
  const active = sortBy === field;
  const indicator = active ? (ordering === "ASCENDING" ? "▲" : "▼") : "↕";
  return (
    <th
      scope="col"
      aria-sort={active ? (ordering === "ASCENDING" ? "ascending" : "descending") : "none"}
      className="px-4 py-3 font-medium"
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className="focus-ring inline-flex items-center gap-1 rounded-sm uppercase hover:text-zinc-800"
      >
        {label}
        <span aria-hidden className={active ? "text-zinc-800" : "text-zinc-600"}>
          {indicator}
        </span>
      </button>
    </th>
  );
}

/** Invoice list rendering: a table (sortable headers) on desktop, cards on mobile. */
export function InvoiceTable({ invoices, sortBy, ordering, onSort }: InvoiceTableProps) {
  return (
    <>
      {/* Desktop / tablet: table */}
      <div className="hidden overflow-x-auto rounded-lg border border-zinc-200 md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs tracking-wide text-zinc-500 uppercase">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Invoice
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Customer
              </th>
              <SortableHeader
                label="Date"
                field="INVOICE_DATE"
                sortBy={sortBy}
                ordering={ordering}
                onSort={onSort}
              />
              <SortableHeader
                label="Due"
                field="DUE_DATE"
                sortBy={sortBy}
                ordering={ordering}
                onSort={onSort}
              />
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {invoices.map((invoice, index) => (
              <tr key={rowKey(invoice, index)} className="text-zinc-900">
                <td className="px-4 py-3 font-medium">{invoice.invoiceNumber || "—"}</td>
                <td className="px-4 py-3">{invoice.customerName || "—"}</td>
                <td className="px-4 py-3">{formatDate(invoice.invoiceDate)}</td>
                <td className="px-4 py-3">{formatDate(invoice.dueDate)}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMoney(invoice.totalAmount, invoice.currency)}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={invoice.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: cards (sorting is driven by the toolbar's Sort control). */}
      <ul className="space-y-3 md:hidden">
        {invoices.map((invoice, index) => (
          <li
            key={rowKey(invoice, index)}
            className="rounded-lg border border-zinc-200 bg-white p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="font-medium text-zinc-900">{invoice.invoiceNumber || "—"}</span>
              <StatusBadge status={invoice.status} />
            </div>
            <p className="mt-1 text-sm text-zinc-600">{invoice.customerName || "—"}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-zinc-500">Amount</dt>
                <dd className="text-zinc-900 tabular-nums">
                  {formatMoney(invoice.totalAmount, invoice.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Date</dt>
                <dd className="text-zinc-900">{formatDate(invoice.invoiceDate)}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Due</dt>
                <dd className="text-zinc-900">{formatDate(invoice.dueDate)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
