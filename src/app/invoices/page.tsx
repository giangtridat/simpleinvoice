import { redirect } from "next/navigation";
import { Suspense } from "react";

import { InvoiceListView } from "@/components/organisms/invoice-list-view";
import { DashboardLayout } from "@/components/templates/dashboard-layout";
import { APP_ROUTES } from "@/constants/app-constants";
import { getSession } from "@/libs/session";

/**
 * Invoice list — the landing page after login. The proxy already validates the
 * session; this getSession() check is defense in depth. The interactive list
 * (search/sort/filter/paginate + URL state) lives in the client `InvoiceListView`.
 */
export default async function InvoicesPage() {
  const session = await getSession();
  if (!session) redirect(APP_ROUTES.LOGIN);

  return (
    <DashboardLayout userName={session.userName} currentRoute={APP_ROUTES.INVOICE_LIST}>
      <Suspense
        fallback={<p className="py-12 text-center text-sm text-zinc-500">Loading invoices…</p>}
      >
        <InvoiceListView />
      </Suspense>
    </DashboardLayout>
  );
}
