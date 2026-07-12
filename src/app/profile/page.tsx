import { redirect } from "next/navigation";
import { Suspense } from "react";

import { UserProfileView } from "@/components/organisms/user-profile-view";
import { DashboardLayout } from "@/components/templates/dashboard-layout";
import { APP_ROUTES } from "@/constants/app-constants";
import { getSession } from "@/libs/session";

/**
 * User profile page. The proxy already validates the session; this getSession()
 * check is defense in depth. The profile itself is fetched client-side (via the
 * BFF) in `UserProfileView`, so tokens never reach the browser.
 */
export default async function ProfilePage() {
  const session = await getSession();
  if (!session) redirect(APP_ROUTES.LOGIN);

  return (
    <DashboardLayout userName={session.userName} currentRoute={APP_ROUTES.PROFILE}>
      <Suspense
        fallback={<p className="py-12 text-center text-sm text-zinc-500">Loading profile…</p>}
      >
        <UserProfileView />
      </Suspense>
    </DashboardLayout>
  );
}
