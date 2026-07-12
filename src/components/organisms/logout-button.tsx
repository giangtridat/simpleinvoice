"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/atoms/button";
import { SignOutIcon } from "@/components/icons/app-icons";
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
    <Button
      type="button"
      variant="secondary"
      className="gap-2 border-transparent px-3 text-zinc-600 shadow-none hover:bg-zinc-100 hover:text-zinc-950"
      onClick={handleLogout}
      isLoading={isPending}
      loadingText="Signing out…"
    >
      <SignOutIcon className="size-4" />
      <span className="hidden sm:inline">Sign out</span>
      <span className="sr-only sm:hidden">Sign out</span>
    </Button>
  );
}
