"use client";

import { useEffect, useState } from "react";

import { Input } from "@/components/atoms/input";
import { SearchIcon } from "@/components/icons/app-icons";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

interface SearchBoxBaseProps {
  initialValue?: string;
  onSearch: (value: string) => void;
  placeholder?: string;
}

type SearchBoxProps = SearchBoxBaseProps &
  ({ id: string; label?: string } | { id?: undefined; label: string });

/**
 * Debounced search input. Provide `label` when it stands alone; when `id` is
 * provided, callers can associate an external visible Label via htmlFor.
 */
export function SearchBox({ id, initialValue = "", onSearch, placeholder, label }: SearchBoxProps) {
  const [value, setValue] = useState(initialValue);
  const [syncedInitial, setSyncedInitial] = useState(initialValue);
  const debounced = useDebouncedValue(value, 350);

  // Adjust state during render (React's recommended pattern) when the URL-derived
  // value changes. But overwrite the input ONLY for a real external change
  // (Back/Forward) — if initialValue matches what we're about to emit (the current
  // debounced value), it's the echo of our own emit, so leave the input alone and
  // don't clobber characters typed during the emit→URL round-trip.
  if (initialValue !== syncedInitial) {
    setSyncedInitial(initialValue);
    if (initialValue !== debounced.trim()) setValue(initialValue);
  }

  // Emit only when the debounced input diverges from the URL-derived value. Once
  // the parent writes it back to the URL, initialValue catches up and we stop —
  // no feedback loop.
  useEffect(() => {
    const next = debounced.trim();
    if (next !== initialValue) onSearch(next);
  }, [debounced, initialValue, onSearch]);

  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-zinc-400" />
      <Input
        id={id}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        className="pl-11"
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}
