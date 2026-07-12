import type { InputHTMLAttributes } from "react";

import { Input } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  /** Validation error message; when set, the field renders in its invalid state. */
  error?: string;
}

/** Label + input + inline error, wired together for accessibility (WCAG). */
export function FormField({ id, label, error, required, ...inputProps }: FormFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      <Input
        id={id}
        required={required}
        aria-required={required || undefined}
        isInvalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error ? (
        <p id={errorId} className="mt-1 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
