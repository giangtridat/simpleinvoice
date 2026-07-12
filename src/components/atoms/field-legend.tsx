import type { HTMLAttributes } from "react";

interface FieldLegendProps extends HTMLAttributes<HTMLLegendElement> {
  /** Compact legends suit dense filter toolbars; md is the default form size. */
  size?: "sm" | "md";
}

/** Shared fieldset legend atom with the same hierarchy as Label. */
export function FieldLegend({ size = "md", className = "", children, ...props }: FieldLegendProps) {
  return (
    <legend
      className={`mb-1.5 font-semibold text-zinc-700 ${size === "sm" ? "text-xs" : "text-sm"} ${className}`}
      {...props}
    >
      {children}
    </legend>
  );
}
