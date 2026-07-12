import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shows a busy state and disables the button. */
  isLoading?: boolean;
  /** Label shown while loading; caller supplies the copy (defaults to children). */
  loadingText?: string;
}

/** Primary action button. */
export function Button({
  isLoading = false,
  loadingText,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      aria-busy={isLoading || undefined}
      className={`inline-flex h-11 w-full items-center justify-center rounded-md bg-indigo-600 px-4 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (loadingText ?? children) : children}
    </button>
  );
}
