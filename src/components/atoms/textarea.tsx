import type { TextareaHTMLAttributes } from "react";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  isInvalid?: boolean;
}

/** Shared multi-line form control atom. */
export function Textarea({ isInvalid = false, className = "", ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={isInvalid || undefined}
      className={`field-base min-h-24 w-full resize-y py-2.5 ${
        isInvalid ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""
      } ${className}`}
      {...props}
    />
  );
}
