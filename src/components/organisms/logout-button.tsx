"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/atoms/button";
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
      onClick={handleLogout}
      isLoading={isPending}
      loadingText="Signing out…"
    >
      Sign out
    </Button>
  );
}
