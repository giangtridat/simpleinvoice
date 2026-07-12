import Link from "next/link";
import type { ReactNode } from "react";

import { DocumentIcon } from "@/components/icons/app-icons";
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
  const initials =
    userName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U";

  return (
    <div className="flex min-h-full flex-1 flex-col bg-[#f6f7fb]">
      <SessionSync variant="protected" />
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href={APP_ROUTES.INVOICE_LIST}
            className="focus-ring flex shrink-0 items-center gap-2.5 rounded-lg"
          >
            <span
              aria-hidden
              className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200"
            >
              <DocumentIcon className="size-5" />
            </span>
            <span className="text-base font-bold tracking-tight text-zinc-950">{APP_NAME}</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden flex-1 items-center gap-1 md:flex">
            <Link
              href={APP_ROUTES.INVOICE_LIST}
              aria-current={currentRoute === APP_ROUTES.INVOICE_LIST ? "page" : undefined}
              className={`focus-ring rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                currentRoute === APP_ROUTES.INVOICE_LIST
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
            >
              Invoices
            </Link>
            <Link
              href={APP_ROUTES.INVOICE_CREATE}
              aria-current={currentRoute === APP_ROUTES.INVOICE_CREATE ? "page" : undefined}
              className={`focus-ring rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                currentRoute === APP_ROUTES.INVOICE_CREATE
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
            >
              Create invoice
            </Link>
          </nav>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href={APP_ROUTES.PROFILE}
              className="focus-ring flex min-w-0 items-center gap-2 rounded-xl p-1.5 pr-2 transition-colors hover:bg-zinc-100"
              aria-label={`Open profile for ${userName}`}
            >
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white"
              >
                {initials}
              </span>
              <span className="hidden max-w-40 truncate text-sm font-medium text-zinc-700 sm:block">
                {userName}
              </span>
            </Link>
            <span aria-hidden className="hidden h-7 w-px bg-zinc-200 sm:block" />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="flex-1 px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto w-full max-w-7xl">
          <Breadcrumbs items={breadcrumbs} />
          {children}
        </div>
      </main>
    </div>
  );
}
