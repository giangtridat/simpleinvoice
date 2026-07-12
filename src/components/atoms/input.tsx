import type { InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Renders the invalid styling and exposes the state to assistive technology. */
  isInvalid?: boolean;
  /** Form controls fill their container by default; compact controls can opt out. */
  fullWidth?: boolean;
}

/**
 * Shared native input atom for text, search, password, date, number, and other
 * single-line input types. It contains presentation only and no form logic.
 */
export function Input({
  isInvalid = false,
  fullWidth = true,
  className = "",
  ...props
}: InputProps) {
  return (
    <input
      aria-invalid={isInvalid || undefined}
      className={`field-base ${fullWidth ? "w-full" : ""} ${
        isInvalid ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""
      } ${className}`}
      {...props}
    />
  );
}
