"use client";

import { useState } from "react";

import { Button } from "@/components/atoms/button";
import { Input } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";

interface PaginationProps {
  pageNum: number;
  pageSize: number;
  total: number;
  onPageChange: (pageNum: number) => void;
}

/** Gap marker between non-contiguous page numbers. */
const ELLIPSIS = "ellipsis";
type PageItem = number | typeof ELLIPSIS;

/**
 * Builds a compact page list for big data: always the first & last page, a window
 * of `siblings` around the current page, and `…` gaps between. E.g. current=500 of
 * 999 → [1, …, 499, 500, 501, …, 999]. Keeps the control a fixed width no matter
 * how many pages exist, while still allowing a jump to the ends.
 */
export function getPaginationItems(current: number, totalPages: number, siblings = 1): PageItem[] {
  const windowStart = Math.max(2, current - siblings);
  const windowEnd = Math.min(totalPages - 1, current + siblings);

  const items: PageItem[] = [1];
  // Only insert a `…` when it hides more than one page; if exactly one page is
  // hidden, show that page number instead (an ellipsis for a single page is silly).
  if (windowStart === 3) items.push(2);
  else if (windowStart > 3) items.push(ELLIPSIS);
  for (let page = windowStart; page <= windowEnd; page += 1) items.push(page);
  if (windowEnd === totalPages - 2) items.push(totalPages - 1);
  else if (windowEnd < totalPages - 2) items.push(ELLIPSIS);
  if (totalPages > 1) items.push(totalPages);
  return items;
}

const paginationButtonClass =
  "min-w-11 disabled:bg-zinc-50 disabled:text-zinc-400 disabled:shadow-none";

/** A "jump to page N" input — essential when there are too many pages to click. */
function GoToPage({
  totalPages,
  current,
  onPageChange,
}: {
  totalPages: number;
  current: number;
  onPageChange: (pageNum: number) => void;
}) {
  const [value, setValue] = useState("");
  if (totalPages <= 1) return null;

  function go() {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) onPageChange(Math.min(Math.max(parsed, 1), totalPages));
    setValue("");
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
      className="flex items-center gap-2"
    >
      <Label
        htmlFor="goto-page"
        size="sm"
        className="mb-0 font-medium whitespace-nowrap text-zinc-500"
      >
        Go to<span className="sr-only"> page</span>
      </Label>
      <Input
        id="goto-page"
        type="number"
        min={1}
        max={totalPages}
        inputMode="numeric"
        value={value}
        placeholder={String(current)}
        onChange={(event) => setValue(event.target.value)}
        fullWidth={false}
        className="w-16 px-2 text-center"
      />
      <Button type="submit" variant="secondary" className="px-3">
        Go
      </Button>
    </form>
  );
}

/** Paginated navigation with first/last, prev/next, windowed page numbers, and jump. */
export function Pagination({ pageNum, pageSize, total, onPageChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(pageNum, 1), totalPages);
  const canPrev = current > 1;
  const canNext = current < totalPages;
  const items = getPaginationItems(current, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="shrink-0">
        {/* Not a live region: the list's own status region announces the result
            count, so an aria-live here would double-announce on every change. */}
        <p className="text-sm font-medium text-zinc-700">
          Page <strong className="font-semibold text-zinc-950">{current}</strong> of {totalPages}
        </p>
        <p className="mt-0.5 text-xs text-zinc-500">
          {total.toLocaleString()} invoice{total === 1 ? "" : "s"}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 lg:justify-center">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className={paginationButtonClass}
          disabled={!canPrev}
          onClick={() => onPageChange(1)}
          aria-label="First page"
        >
          <span aria-hidden>«</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          className={paginationButtonClass}
          disabled={!canPrev}
          onClick={() => onPageChange(current - 1)}
          aria-label="Previous page"
        >
          <span aria-hidden>‹</span>
          <span className="sr-only sm:not-sr-only sm:ml-1">Previous</span>
        </Button>

        {items.map((item, index) =>
          item === ELLIPSIS ? (
            <span
              key={`ellipsis-${index}`}
              className="px-1 text-sm text-zinc-400 select-none"
              aria-hidden
            >
              …
            </span>
          ) : (
            <Button
              key={item}
              type="button"
              variant={item === current ? "primary" : "secondary"}
              size="icon"
              className={`${paginationButtonClass} ${item === current ? "border border-indigo-600 font-semibold" : ""}`}
              aria-label={`Page ${item}`}
              aria-current={item === current ? "page" : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </Button>
          ),
        )}

        <Button
          type="button"
          variant="secondary"
          className={paginationButtonClass}
          disabled={!canNext}
          onClick={() => onPageChange(current + 1)}
          aria-label="Next page"
        >
          <span className="sr-only sm:not-sr-only sm:mr-1">Next</span>
          <span aria-hidden>›</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className={paginationButtonClass}
          disabled={!canNext}
          onClick={() => onPageChange(totalPages)}
          aria-label="Last page"
        >
          <span aria-hidden>»</span>
        </Button>
      </div>

      <div className="shrink-0 border-t border-zinc-100 pt-4 lg:border-t-0 lg:pt-0">
        <GoToPage totalPages={totalPages} current={current} onPageChange={onPageChange} />
      </div>
    </nav>
  );
}
