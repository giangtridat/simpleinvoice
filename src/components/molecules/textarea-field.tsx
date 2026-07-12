import type { TextareaHTMLAttributes } from "react";

import { Label } from "@/components/atoms/label";
import { Textarea } from "@/components/atoms/textarea";

interface TextareaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  error?: string;
}

export function TextareaField({ id, label, error, required, ...props }: TextareaFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      <Textarea
        id={id}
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
