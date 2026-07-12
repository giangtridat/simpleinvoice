import type { ReactNode } from "react";

import type { CreateInvoiceField } from "@/helpers/invoice-create";
import type { FieldErrors } from "@/helpers/validation";
import type { CreateInvoiceInput } from "@/shared/invoice";

/**
 * Props shared by every Create-Invoice form section. The parent form owns the
 * state; each section is a controlled, presentational slice that reads `values`
 * / `errors` and reports edits through `onFieldChange`.
 */
export interface InvoiceFormSectionProps {
  values: CreateInvoiceInput;
  errors: FieldErrors<CreateInvoiceField>;
  onFieldChange: (field: CreateInvoiceField, value: string) => void;
}

/** Card wrapper giving each section a consistent title, description and frame. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/40 sm:p-6">
      <div className="mb-5 border-b border-zinc-100 pb-4">
        <h2 className="text-base font-semibold text-zinc-950">{title}</h2>
        <p className="mt-1 text-sm text-zinc-500">{description}</p>
      </div>
      {children}
    </section>
  );
}
