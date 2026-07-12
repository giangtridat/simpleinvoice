import type { InputHTMLAttributes } from "react";

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Renders the invalid styling and sets aria-invalid. */
  isInvalid?: boolean;
}

/**
 * Single-line text/password input.
 * Border/placeholder use zinc-500 so the input boundary and hint text meet WCAG
 * 1.4.11 non-text (≥3:1) and 1.4.3 text (≥4.5:1) contrast on a white background.
 */
export function TextInput({ isInvalid = false, className = "", ...props }: TextInputProps) {
  return (
    <input
      aria-invalid={isInvalid || undefined}
      className={`h-11 w-full rounded-md border bg-white px-3 text-sm text-zinc-900 transition-colors outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-indigo-500 ${
        isInvalid ? "border-red-500 focus:ring-red-500" : "border-zinc-500"
      } ${className}`}
      {...props}
    />
  );
}
