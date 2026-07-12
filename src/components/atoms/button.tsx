import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual hierarchy: filled primary, outlined secondary, or chrome-free ghost. */
  variant?: ButtonVariant;
  /** Controls the shared height/padding; icon keeps a 44px accessible target. */
  size?: ButtonSize;
  /** Stretch to the container width (e.g. form submit). */
  fullWidth?: boolean;
  /** Shows a busy state and disables the button. */
  isLoading?: boolean;
  /** Label shown while loading; caller supplies the copy (defaults to children). */
  loadingText?: string;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "bg-indigo-600 text-white shadow-sm shadow-indigo-200 hover:bg-indigo-700",
  secondary: "border border-zinc-300 bg-white text-zinc-700 shadow-sm hover:bg-zinc-50",
  ghost: "bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3",
  md: "min-h-11 px-4",
  icon: "size-11 shrink-0 p-0",
};

/** Shared action button with consistent hierarchy, sizing, focus, and busy states. */
export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  isLoading = false,
  loadingText,
  disabled,
  type = "button",
  className = "",
  children,
  ...props
}: Readonly<ButtonProps>) {
  return (
    <button
      type={type}
      aria-busy={isLoading || undefined}
      className={`focus-ring inline-flex items-center justify-center rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (loadingText ?? children) : children}
    </button>
  );
}
