import type { SelectHTMLAttributes } from "react";

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options: readonly SelectOption[];
  fullWidth?: boolean;
}

/** Shared native select atom; callers provide a visible label or aria-label. */
export function Select({ options, fullWidth = true, className = "", ...props }: SelectProps) {
  return (
    <select className={`field-base ${fullWidth ? "w-full" : ""} ${className}`} {...props}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
