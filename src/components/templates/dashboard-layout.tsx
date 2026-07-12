import Link from "next/link";
import type { ReactNode } from "react";

import { Breadcrumbs } from "@/components/molecules/breadcrumbs";
import { LogoutButton } from "@/components/organisms/logout-button";
import { SessionSync } from "@/components/organisms/session-sync";
import { APP_NAME, APP_ROUTES } from "@/constants/app-constants";
import { buildBreadcrumbs } from "@/constants/navigation-constants";

interface DashboardLayoutProps {
  userName: string;
  /** The page's own route (from APP_ROUTES) — drives the breadcrumb trail. */
  currentRoute?: string;
  children: ReactNode;
}

/** Authenticated app shell: header (brand + user + sign out) over the page body. */
export function DashboardLayout({ userName, currentRoute, children }: DashboardLayoutProps) {
  const breadcrumbs = currentRoute ? buildBreadcrumbs(currentRoute) : [];
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <SessionSync variant="protected" />
      <header className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 sm:px-6">
        <Link
          href={APP_ROUTES.INVOICE_LIST}
          className="focus-ring rounded-sm text-base font-semibold text-zinc-900"
        >
          {APP_NAME}
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={APP_ROUTES.PROFILE}
            className="focus-ring max-w-[40vw] truncate rounded-sm py-1 text-sm text-zinc-600 hover:text-zinc-900 hover:underline"
          >
            {userName}
          </Link>
          <LogoutButton />
        </div>
      </header>
      <main className="flex-1 px-4 py-8 sm:px-6">
        <div className="mx-auto w-full max-w-5xl">
          <Breadcrumbs items={breadcrumbs} />
          {children}
        </div>
      </main>
    </div>
  );
}
