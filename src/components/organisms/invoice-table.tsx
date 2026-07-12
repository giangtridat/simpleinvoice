import { Button } from "@/components/atoms/button";
import { StatusBadge } from "@/components/atoms/status-badge";
import { MoneyAmount } from "@/components/atoms/money-amount";
import type { InvoiceOrdering, InvoiceSortField } from "@/constants/app-constants";
import { formatDate } from "@/helpers/format";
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

function customerInitials(name: string): string {
  if (!name) return "—";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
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
      className="px-5 py-3.5 font-semibold"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onSort(field)}
        className="-mx-3 -my-2 gap-1.5 normal-case"
      >
        {label}
        <span aria-hidden className={active ? "text-indigo-600" : "text-zinc-400"}>
          {indicator}
        </span>
      </Button>
    </th>
  );
}

/** Invoice list rendering: a table (sortable headers) on desktop, cards on mobile. */
export function InvoiceTable({ invoices, sortBy, ordering, onSort }: InvoiceTableProps) {
  return (
    <>
      {/* Desktop / tablet: table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm shadow-zinc-200/50 md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Invoice results</caption>
          <thead className="border-b border-zinc-200 bg-zinc-50/80 text-xs text-zinc-500">
            <tr>
              <th scope="col" className="px-5 py-3.5 font-semibold">
                Invoice
              </th>
              <th scope="col" className="px-5 py-3.5 font-semibold">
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
              <th scope="col" className="px-5 py-3.5 text-right font-semibold">
                Amount
              </th>
              <th scope="col" className="px-5 py-3.5 font-semibold">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {invoices.map((invoice, index) => (
              <tr
                key={rowKey(invoice, index)}
                className="text-zinc-700 transition-colors hover:bg-indigo-50/30"
              >
                <td className="px-5 py-4">
                  <p className="font-semibold text-zinc-950">{invoice.invoiceNumber || "—"}</p>
                  {invoice.invoiceReference ? (
                    <p className="mt-0.5 text-xs text-zinc-500">{invoice.invoiceReference}</p>
                  ) : null}
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700"
                    >
                      {customerInitials(invoice.customerName)}
                    </span>
                    <span className="font-medium text-zinc-800">{invoice.customerName || "—"}</span>
                  </div>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">{formatDate(invoice.invoiceDate)}</td>
                <td className="px-5 py-4 whitespace-nowrap">{formatDate(invoice.dueDate)}</td>
                <td className="px-5 py-4 text-right">
                  <MoneyAmount amount={invoice.totalAmount} currency={invoice.currency} />
                </td>
                <td className="px-5 py-4">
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
            className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-zinc-950">{invoice.invoiceNumber || "—"}</p>
                {invoice.invoiceReference ? (
                  <p className="mt-0.5 text-xs text-zinc-500">{invoice.invoiceReference}</p>
                ) : null}
              </div>
              <StatusBadge status={invoice.status} />
            </div>
            <div className="mt-4 flex items-center gap-2.5 border-t border-zinc-100 pt-4">
              <span
                aria-hidden
                className="grid size-8 place-items-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700"
              >
                {customerInitials(invoice.customerName)}
              </span>
              <p className="text-sm font-medium text-zinc-800">{invoice.customerName || "—"}</p>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-zinc-50 p-3 text-sm">
              <div className="col-span-2">
                <dt className="text-xs text-zinc-500">Amount</dt>
                <dd className="mt-1">
                  <MoneyAmount
                    amount={invoice.totalAmount}
                    currency={invoice.currency}
                    align="start"
                    size="md"
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Invoice date</dt>
                <dd className="mt-0.5 font-medium text-zinc-800">
                  {formatDate(invoice.invoiceDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Due date</dt>
                <dd className="mt-0.5 font-medium text-zinc-800">{formatDate(invoice.dueDate)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
