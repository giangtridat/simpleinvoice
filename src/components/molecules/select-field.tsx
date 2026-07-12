import type { SelectHTMLAttributes } from "react";

import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  error?: string;
}

export function SelectField({ id, label, options, error, required, ...props }: SelectFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      <Select
        id={id}
        options={options}
        required={required}
        aria-required={required || undefined}
        aria-describedby={error ? errorId : undefined}
        isInvalid={Boolean(error)}
        {...props}
      />
      {error ? (
        <p id={errorId} className="mt-1 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
