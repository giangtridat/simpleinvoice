import { redirect } from "next/navigation";

import { InvoiceCreateForm } from "@/components/organisms/invoice-create-form";
import { DashboardLayout } from "@/components/templates/dashboard-layout";
import { APP_ROUTES } from "@/constants/app-constants";
import { getSession } from "@/libs/session";

export default async function CreateInvoicePage() {
  const session = await getSession();
  if (!session) redirect(APP_ROUTES.LOGIN);

  return (
    <DashboardLayout userName={session.userName} currentRoute={APP_ROUTES.INVOICE_CREATE}>
      <section aria-labelledby="create-invoice-heading" className="mx-auto max-w-5xl">
        <div className="mb-7">
          <p className="mb-1 text-sm font-semibold tracking-wide text-indigo-600 uppercase">
            Billing workspace
          </p>
          <h1
            id="create-invoice-heading"
            className="text-3xl font-bold tracking-tight text-zinc-950"
          >
            Create invoice
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Add customer, payment and line-item details. Invoice identifiers are generated securely
            when you submit.
          </p>
        </div>
        <InvoiceCreateForm />
      </section>
    </DashboardLayout>
  );
}
