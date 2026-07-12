"use client";

import { useEffect, useState } from "react";

import { TextInput } from "@/components/atoms/text-input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

interface SearchBoxProps {
  initialValue?: string;
  onSearch: (value: string) => void;
  placeholder?: string;
  label: string;
}

/** Debounced search input. Emits `onSearch` only after the user pauses typing. */
export function SearchBox({ initialValue = "", onSearch, placeholder, label }: SearchBoxProps) {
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
    <TextInput
      type="search"
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
}
