import type { ReactNode } from "react";

interface StatusLayoutProps {
  /** Optional status code shown above the title (e.g. "404"). */
  code?: string;
  title: string;
  description?: string;
  /** Optional action (a link or button). */
  action?: ReactNode;
}

/** Centered card for status screens (404, error). */
export function StatusLayout({ code, title, description, action }: StatusLayoutProps) {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-zinc-50 px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        {code ? <p className="text-sm font-semibold text-indigo-600">{code}</p> : null}
        <h1 className="mt-2 text-2xl font-semibold text-zinc-900">{title}</h1>
        {description ? <p className="mt-2 text-sm text-zinc-600">{description}</p> : null}
        {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
      </div>
    </main>
  );
}
