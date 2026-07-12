import type { SelectHTMLAttributes } from "react";

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options: readonly SelectOption[];
  fullWidth?: boolean;
  isInvalid?: boolean;
}

/** Shared native select atom; callers provide a visible label or aria-label. */
export function Select({
  options,
  fullWidth = true,
  isInvalid = false,
  className = "",
  ...props
}: SelectProps) {
  return (
    <select
      aria-invalid={isInvalid || undefined}
      className={`field-base ${fullWidth ? "w-full" : ""} ${
        isInvalid ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""
      } ${className}`}
      {...props}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
