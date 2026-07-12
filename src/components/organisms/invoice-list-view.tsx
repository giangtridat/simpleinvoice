"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { Button } from "@/components/atoms/button";
import { Select } from "@/components/atoms/select";
import { Pagination } from "@/components/molecules/pagination";
import { QueryError } from "@/components/molecules/query-error";
import { SearchBox } from "@/components/molecules/search-box";
import { InvoiceTable } from "@/components/organisms/invoice-table";
import {
  INVOICE_SORT_OPTIONS,
  INVOICE_STATUS_OPTIONS,
  type InvoiceSortField,
} from "@/constants/app-constants";
import { parseInvoiceListQuery, toBrowserQuery } from "@/helpers/invoice-query";
import { useInvoiceListQuery } from "@/page-actions/invoice-list-actions";
import type { InvoiceListParams } from "@/shared/invoice";

export function InvoiceListView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const params = parseInvoiceListQuery(searchParams);
  const query = useInvoiceListQuery(params);

  const applyParams = useCallback(
    (patch: Partial<InvoiceListParams>, resetPage = true) => {
      const next: InvoiceListParams = {
        ...params,
        ...patch,
        pageNum: resetPage ? 1 : (patch.pageNum ?? params.pageNum),
      };
      const queryString = new URLSearchParams(toBrowserQuery(next)).toString();
      const url = queryString ? `${pathname}?${queryString}` : pathname;
      // Filter/sort/search churn should not spam history (replace); paging is real
      // navigation (push) so Back walks through pages.
      if (resetPage) router.replace(url);
      else router.push(url);
    },
    [params, pathname, router],
  );

  // Clicking a column header sorts by it; clicking the active one flips direction.
  const handleSort = useCallback(
    (field: InvoiceSortField) => {
      const ordering =
        params.sortBy === field && params.ordering === "DESCENDING" ? "ASCENDING" : "DESCENDING";
      applyParams({ sortBy: field, ordering });
    },
    [params.sortBy, params.ordering, applyParams],
  );

  const hasActiveFilters = Boolean(
    params.keyword || params.status || params.fromDate || params.toDate,
  );

  const invoicesCount = query.data?.invoices.length ?? 0;
  const total = query.data?.paging.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / (query.data?.paging.pageSize || 1)));
  const statusMessage = query.isError
    ? "Couldn't load invoices."
    : query.isPending
      ? "Loading invoices…"
      : invoicesCount > 0
        ? `${total} invoice${total === 1 ? "" : "s"} found.`
        : total > 0
          ? "This page is empty."
          : "No invoices found.";

  return (
    <section aria-labelledby="invoices-heading" className="flex flex-col gap-4">
      <h1 id="invoices-heading" className="text-xl font-semibold text-zinc-900">
        Invoices
      </h1>

      {/* Always-mounted live region so SR users hear loading/results/empty changes. */}
      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="sm:max-w-xs sm:flex-1">
          <SearchBox
            label="Search invoices by number"
            placeholder="Search invoice number…"
            initialValue={params.keyword ?? ""}
            onSearch={(keyword) => applyParams({ keyword: keyword || undefined })}
          />
        </div>
        <Select
          aria-label="Filter by status"
          options={INVOICE_STATUS_OPTIONS}
          value={params.status ?? ""}
          onChange={(event) =>
            applyParams({
              status: (event.target.value || undefined) as InvoiceListParams["status"],
            })
          }
        />
        {/* INVOICE-date range filter (upstream fromDate/toDate). The caption makes it
            clear WHICH date is filtered — the table shows both a Date and a Due column. */}
        <div
          role="group"
          aria-label="Invoice date range"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="mr-1 text-sm text-zinc-600">Invoice date</span>
          <label className="flex items-center gap-1 text-sm text-zinc-600">
            <span className="whitespace-nowrap">From</span>
            <input
              type="date"
              aria-label="Invoice date from"
              className="field-base"
              value={params.fromDate ?? ""}
              max={params.toDate}
              onChange={(event) => applyParams({ fromDate: event.target.value || undefined })}
            />
          </label>
          <label className="flex items-center gap-1 text-sm text-zinc-600">
            <span className="whitespace-nowrap">To</span>
            <input
              type="date"
              aria-label="Invoice date to"
              className="field-base"
              value={params.toDate ?? ""}
              min={params.fromDate}
              onChange={(event) => applyParams({ toDate: event.target.value || undefined })}
            />
          </label>
        </div>
        {/* Sorting on desktop is via clickable table headers; the dropdown is a
            fallback for mobile (card view has no column headers). */}
        <div className="md:hidden">
          <Select
            aria-label="Sort invoices"
            options={INVOICE_SORT_OPTIONS}
            value={`${params.sortBy}:${params.ordering}`}
            onChange={(event) => {
              const [sortBy, ordering] = event.target.value.split(":");
              applyParams({
                sortBy: sortBy as InvoiceListParams["sortBy"],
                ordering: ordering as InvoiceListParams["ordering"],
              });
            }}
          />
        </div>
        {/* Reset search + filters to default in one click (sort is a view pref, kept).
            Shown only when a filter is active so it doesn't clutter the default view. */}
        {hasActiveFilters ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              applyParams({
                keyword: undefined,
                status: undefined,
                fromDate: undefined,
                toDate: undefined,
              })
            }
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      {query.isError ? (
        <QueryError error={query.error} onRetry={query.refetch} />
      ) : query.isPending ? (
        <p className="py-12 text-center text-sm text-zinc-500">Loading invoices…</p>
      ) : (
        <div
          className={`flex flex-col gap-4 ${query.isPlaceholderData ? "opacity-60" : ""}`}
          aria-busy={query.isPlaceholderData || undefined}
        >
          {query.data.invoices.length > 0 ? (
            <InvoiceTable
              invoices={query.data.invoices}
              sortBy={params.sortBy}
              ordering={params.ordering}
              onSort={handleSort}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
              {query.data.paging.total > 0 ? (
                // Overflowed page (e.g. a stale deep link) — offer a working way back.
                <div className="flex flex-col items-center gap-3">
                  <p className="text-sm text-zinc-600">This page is empty.</p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => applyParams({ pageNum: lastPage }, false)}
                  >
                    Go to last page
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-zinc-600">No invoices found.</p>
              )}
            </div>
          )}
          {query.data.paging.total > 0 ? (
            <Pagination
              pageNum={query.data.paging.pageNum}
              pageSize={query.data.paging.pageSize}
              total={query.data.paging.total}
              onPageChange={(pageNum) => applyParams({ pageNum }, false)}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
