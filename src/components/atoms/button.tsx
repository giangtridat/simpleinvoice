import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style. `primary` = filled indigo, `secondary` = outlined. */
  variant?: ButtonVariant;
  /** Stretch to the container width (e.g. form submit). */
  fullWidth?: boolean;
  /** Shows a busy state and disables the button. */
  isLoading?: boolean;
  /** Label shown while loading; caller supplies the copy (defaults to children). */
  loadingText?: string;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-700",
  secondary: "border border-zinc-300 text-zinc-700 hover:bg-zinc-50",
};

/** Shared action button (primary/secondary). Passes through all native button props. */
export function Button({
  variant = "primary",
  fullWidth = false,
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
      className={`focus-ring inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASS[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (loadingText ?? children) : children}
    </button>
  );
}
