"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { APP_ROUTES } from "@/constants/app-constants";
import { logoutRequest } from "@/page-actions/auth-actions";

/** Signs the user out (clears the session cookie) and returns to /login. */
export function LogoutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleLogout() {
    setIsPending(true);
    try {
      await logoutRequest();
    } catch {
      // Even if the request fails, send the user to /login; the proxy will
      // clear any lingering/invalid cookie there.
    } finally {
      router.replace(APP_ROUTES.LOGIN);
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isPending}
      aria-busy={isPending || undefined}
      className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
    >
      {isPending ? "Signing out…" : "Sign out"}
    </button>
  );
}
