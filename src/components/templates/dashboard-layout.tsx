import type { ReactNode } from "react";

import { LogoutButton } from "@/components/organisms/logout-button";
import { SessionSync } from "@/components/organisms/session-sync";
import { APP_NAME } from "@/constants/app-constants";

interface DashboardLayoutProps {
  userName: string;
  children: ReactNode;
}

/** Authenticated app shell: header (brand + user + sign out) over the page body. */
export function DashboardLayout({ userName, children }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <SessionSync variant="protected" />
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 sm:px-6">
        <span className="text-base font-semibold text-zinc-900">{APP_NAME}</span>
        <div className="flex items-center gap-3">
          <span className="text-sm text-zinc-600">{userName}</span>
          <LogoutButton />
        </div>
      </header>
      <main className="flex-1 px-4 py-8 sm:px-6">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
