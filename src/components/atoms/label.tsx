import type { LabelHTMLAttributes } from "react";

/** Form field label. */
export function Label({
  className = "",
  children,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={`mb-1 block text-sm font-medium text-zinc-700 ${className}`} {...props}>
      {children}
    </label>
  );
}
