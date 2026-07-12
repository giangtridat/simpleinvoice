import type { ReactNode } from "react";

import { SessionSync } from "@/components/organisms/session-sync";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/** Centered card layout for unauthenticated screens (login). */
export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      {/* If this tab becomes authenticated (login in another tab), move into the app. */}
      <SessionSync variant="guest" />
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <header className="mb-6">
          <h1 className="text-xl font-semibold text-zinc-900">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-zinc-500">{subtitle}</p> : null}
        </header>
        {children}
      </div>
    </main>
  );
}
