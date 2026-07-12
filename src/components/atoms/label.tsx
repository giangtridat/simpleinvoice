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
  return (
    <label
      className={`mb-1.5 block font-semibold text-zinc-700 ${size === "sm" ? "text-xs" : "text-sm"} ${className}`}
      {...props}
    >
      {children}
      {required ? (
        <span className="ml-0.5 text-red-600" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );
}
