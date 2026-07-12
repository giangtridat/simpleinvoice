"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/atoms/button";
import { FieldLegend } from "@/components/atoms/field-legend";
import { Input } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";
import { CloseIcon, DocumentIcon, FilterIcon } from "@/components/icons/app-icons";
import { Pagination } from "@/components/molecules/pagination";
import { QueryError } from "@/components/molecules/query-error";
import { SearchBox } from "@/components/molecules/search-box";
import { InvoiceTable } from "@/components/organisms/invoice-table";
import {
  APP_ROUTES,
  INVOICE_SORT_OPTIONS,
  INVOICE_STATUS_OPTIONS,
  type InvoiceSortField,
} from "@/constants/app-constants";
import { parseInvoiceListQuery, toBrowserQuery } from "@/helpers/invoice-query";
import { useInvoiceListQuery } from "@/page-actions/invoice-list-actions";
import type { InvoiceListParams } from "@/shared/invoice";

function isReloadNavigation(): boolean {
  if (typeof window === "undefined") return false;
  return window.performance
    .getEntriesByType?.("navigation")
    .some(
      (entry): entry is PerformanceNavigationTiming => "type" in entry && entry.type === "reload",
    );
}

export function InvoiceListView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const params = parseInvoiceListQuery(searchParams);
  const [isReloadResetPending, setIsReloadResetPending] = useState(
    () => searchParams.size > 0 && isReloadNavigation(),
  );
  const query = useInvoiceListQuery(params, { enabled: !isReloadResetPending });

  // A deliberate browser reload (F5/Cmd+R) starts a fresh list session. Normal
  // client navigation and Back/Forward still preserve URL state; only `reload`
  // clears search/filter/sort/page and lets the parser reapply current defaults.
  useEffect(() => {
    if (!isReloadResetPending) return;
    if (searchParams.size > 0) {
      router.replace(pathname);
      return;
    }

    // The clean URL is now committed. Enabling the query here guarantees the
    // stale pre-reset params never reach the BFF, while later filters work normally.
    const enableQueryTimer = window.setTimeout(() => setIsReloadResetPending(false), 0);
    return () => window.clearTimeout(enableQueryTimer);
  }, [isReloadResetPending, pathname, router, searchParams]);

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
    <section aria-labelledby="invoices-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-sm font-semibold tracking-wide text-indigo-600 uppercase">
            Billing workspace
          </p>
          <h1 id="invoices-heading" className="text-3xl font-bold tracking-tight text-zinc-950">
            Invoices
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Find, review and track every customer invoice from one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!query.isPending && !query.isError ? (
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-600 shadow-sm">
              <span aria-hidden className="size-2 rounded-full bg-emerald-500" />
              <span>
                <strong className="font-semibold text-zinc-950">{total.toLocaleString()}</strong>{" "}
                total
              </span>
            </div>
          ) : null}
          <Link
            href={APP_ROUTES.INVOICE_CREATE}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm shadow-indigo-200 transition-colors hover:bg-indigo-700"
          >
            Create invoice
          </Link>
        </div>
      </div>

      {/* Always-mounted live region so SR users hear loading/results/empty changes. */}
      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
            <FilterIcon className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Filter invoices</h2>
            <p className="text-xs text-zinc-500">Results update automatically</p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(16rem,1.4fr)_minmax(10rem,.65fr)_minmax(21rem,1.35fr)_auto] lg:items-end">
          <div>
            <Label htmlFor="invoice-search" size="sm">
              Search
            </Label>
            <SearchBox
              id="invoice-search"
              placeholder="Invoice number…"
              initialValue={params.keyword ?? ""}
              onSearch={(keyword) => applyParams({ keyword: keyword || undefined })}
            />
          </div>

          <div>
            <Label htmlFor="invoice-status" size="sm">
              Status
            </Label>
            <Select
              id="invoice-status"
              options={INVOICE_STATUS_OPTIONS}
              className="w-full"
              value={params.status ?? ""}
              onChange={(event) =>
                applyParams({
                  status: (event.target.value || undefined) as InvoiceListParams["status"],
                })
              }
            />
          </div>

          {/* INVOICE-date range filter (upstream fromDate/toDate). */}
          <fieldset className="min-w-0">
            <FieldLegend size="sm">Invoice date</FieldLegend>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="min-w-0">
                <Label htmlFor="invoice-date-from" className="sr-only">
                  Invoice date from
                </Label>
                <Input
                  id="invoice-date-from"
                  type="date"
                  className="min-w-0"
                  value={params.fromDate ?? ""}
                  max={params.toDate}
                  onChange={(event) => applyParams({ fromDate: event.target.value || undefined })}
                />
              </div>
              <span aria-hidden className="text-sm text-zinc-400">
                to
              </span>
              <div className="min-w-0">
                <Label htmlFor="invoice-date-to" className="sr-only">
                  Invoice date to
                </Label>
                <Input
                  id="invoice-date-to"
                  type="date"
                  className="min-w-0"
                  value={params.toDate ?? ""}
                  min={params.fromDate}
                  onChange={(event) => applyParams({ toDate: event.target.value || undefined })}
                />
              </div>
            </div>
          </fieldset>

          <div className="flex items-center gap-2 lg:justify-end">
            {/* Sorting on desktop is via clickable table headers; this is the mobile fallback. */}
            <div className="min-w-0 flex-1 md:hidden">
              <Label htmlFor="invoice-sort" size="sm">
                Sort by
              </Label>
              <Select
                id="invoice-sort"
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

            {hasActiveFilters ? (
              <Button
                type="button"
                variant="secondary"
                aria-label="Clear filters"
                className="mt-[1.375rem] shrink-0 gap-2 border-zinc-300 whitespace-nowrap"
                onClick={() =>
                  applyParams({
                    keyword: undefined,
                    status: undefined,
                    fromDate: undefined,
                    toDate: undefined,
                  })
                }
              >
                <CloseIcon className="size-4" />
                Clear
              </Button>
            ) : (
              <div className="hidden h-11 lg:block" />
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {!query.isPending && !query.isError ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-950">All invoices</h2>
              <p className="mt-0.5 text-sm text-zinc-500">
                {total.toLocaleString()} result{total === 1 ? "" : "s"}
                {hasActiveFilters ? " matching your filters" : ""}
              </p>
            </div>
            <span className="hidden text-xs text-zinc-500 sm:block">Click Date or Due to sort</span>
          </div>
        ) : null}

        {query.isError ? (
          <QueryError error={query.error} onRetry={query.refetch} />
        ) : query.isPending ? (
          <div className="rounded-2xl border border-zinc-200 bg-white py-20 text-center shadow-sm">
            <span
              aria-hidden
              className="mx-auto mb-3 block size-6 animate-spin rounded-full border-2 border-zinc-200 border-t-indigo-600"
            />
            <p className="text-sm text-zinc-500">Loading invoices…</p>
          </div>
        ) : (
          <div
            className={`flex flex-col gap-4 transition-opacity ${query.isPlaceholderData ? "opacity-60" : ""}`}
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
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center shadow-sm">
                {query.data.paging.total > 0 ? (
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
                  <div className="mx-auto max-w-sm">
                    <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-zinc-100 text-zinc-500">
                      <DocumentIcon className="size-5" />
                    </span>
                    <p className="font-medium text-zinc-900">No invoices found</p>
                    <p className="mt-1 text-sm text-zinc-500">
                      Try changing or clearing your current filters.
                    </p>
                  </div>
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
      </div>
    </section>
  );
}
