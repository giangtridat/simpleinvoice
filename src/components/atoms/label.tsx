import type { LabelHTMLAttributes } from "react";

interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  /** Compact labels suit dense filter toolbars; md is the default form label. */
  size?: "sm" | "md";
  /** Adds a visual required marker; the input still owns aria-required. */
  required?: boolean;
}

/** Shared form label atom with consistent hierarchy and required state. */
export function Label({
  size = "md",
  required = false,
  className = "",
  children,
  ...props
}: LabelProps) {
  // The required marker sits OUTSIDE <label> so the label's accessible name (and
  // `getByLabelText`) is exactly the field name, not "Field name*". The input still
  // owns `aria-required`, so screen readers announce the required state.
  return (
    <span className="mb-1.5 flex items-center gap-0.5">
      <label
        className={`block font-semibold text-zinc-700 ${size === "sm" ? "text-xs" : "text-sm"} ${className}`}
        {...props}
      >
        {children}
      </label>
      {required ? (
        <span className="text-red-600" aria-hidden="true">
          *
        </span>
      ) : null}
    </span>
  );
}
