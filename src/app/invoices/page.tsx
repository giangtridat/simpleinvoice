import { redirect } from "next/navigation";

import { DashboardLayout } from "@/components/templates/dashboard-layout";
import { APP_ROUTES } from "@/constants/app-constants";
import { getSession } from "@/libs/session";

/**
 * Invoice list — the landing page after login. This is a Phase-1 shell (header +
 * sign out + empty state); the actual list with search/sort/filter/pagination
 * arrives in Phase 2. The proxy already validates the session; this getSession()
 * check is defense in depth.
 */
export default async function InvoicesPage() {
  const session = await getSession();
  if (!session) redirect(APP_ROUTES.LOGIN);

  return (
    <DashboardLayout userName={session.userName}>
      <h1 className="text-xl font-semibold text-zinc-900">Invoices</h1>
      <div className="mt-6 rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
        <p className="text-sm text-zinc-600">
          You&apos;re signed in. The invoice list — with search, sorting, filtering and pagination —
          arrives in Phase 2.
        </p>
      </div>
    </DashboardLayout>
  );
}
