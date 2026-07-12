"use client";

import { useState } from "react";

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

const controlClass =
  "focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-300 px-2.5 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50";
const activePageClass =
  "focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-900 bg-zinc-900 px-3 py-2 text-sm font-semibold text-white";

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
      className="flex items-center gap-1.5"
    >
      <label htmlFor="goto-page" className="text-sm whitespace-nowrap text-zinc-600">
        Go to page
      </label>
      <input
        id="goto-page"
        type="number"
        min={1}
        max={totalPages}
        inputMode="numeric"
        value={value}
        placeholder={String(current)}
        onChange={(event) => setValue(event.target.value)}
        className="h-11 w-16 rounded-md border border-zinc-500 px-2 text-sm text-zinc-900 focus:ring-2 focus:ring-indigo-500"
      />
      <button type="submit" className={controlClass}>
        Go
      </button>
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
    <nav aria-label="Pagination" className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Not a live region: the list's own status region announces the result
            count, so an aria-live here would double-announce on every change. */}
        <p className="text-sm text-zinc-600">
          Page {current} of {totalPages} · {total} invoice{total === 1 ? "" : "s"}
        </p>
        <GoToPage totalPages={totalPages} current={current} onPageChange={onPageChange} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={controlClass}
          disabled={!canPrev}
          onClick={() => onPageChange(1)}
          aria-label="First page"
        >
          «
        </button>
        <button
          type="button"
          className={controlClass}
          disabled={!canPrev}
          onClick={() => onPageChange(current - 1)}
          aria-label="Previous page"
        >
          Prev
        </button>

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
            <button
              key={item}
              type="button"
              className={item === current ? activePageClass : controlClass}
              aria-label={`Page ${item}`}
              aria-current={item === current ? "page" : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          className={controlClass}
          disabled={!canNext}
          onClick={() => onPageChange(current + 1)}
          aria-label="Next page"
        >
          Next
        </button>
        <button
          type="button"
          className={controlClass}
          disabled={!canNext}
          onClick={() => onPageChange(totalPages)}
          aria-label="Last page"
        >
          »
        </button>
      </div>
    </nav>
  );
}
