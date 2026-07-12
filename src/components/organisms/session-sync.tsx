"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import {
  APP_ROUTES,
  AUTH_SYNC_EVENTS,
  AUTH_SYNC_STORAGE_KEY,
  BFF_API_ROUTES,
} from "@/constants/app-constants";
import { bffApiClient } from "@/libs/api-handler";

/**
 * Keeps auth state consistent across tabs. Renders nothing.
 *
 *  - `variant="protected"` (mount in authenticated shells): a logout in another
 *    tab, or an expired/cleared session detected on focus, sends this tab to /login.
 *  - `variant="guest"` (mount on /login): a login in another tab, or an existing
 *    session detected on focus, sends this tab into the app.
 *
 * Triggers: the cross-tab `storage` event (immediate) + a re-check of
 * `/api/auth/session` when the tab regains focus (fallback / catches expiry). The
 * broadcast value carries no token.
 */
export function SessionSync({ variant }: { variant: "protected" | "guest" }) {
  const router = useRouter();

  useEffect(() => {
    const isProtected = variant === "protected";
    const target = isProtected ? APP_ROUTES.LOGIN : APP_ROUTES.INVOICE_LIST;
    const listenFor = isProtected ? AUTH_SYNC_EVENTS.LOGOUT : AUTH_SYNC_EVENTS.LOGIN;

    function go() {
      router.replace(target);
      router.refresh();
    }

    function handleStorage(event: StorageEvent) {
      if (event.key === AUTH_SYNC_STORAGE_KEY && event.newValue?.startsWith(listenFor)) {
        go();
      }
    }

    async function revalidateOnFocus() {
      if (document.visibilityState !== "visible") return;
      try {
        await bffApiClient.get(BFF_API_ROUTES.SESSION);
        // Session is valid: leave a protected tab alone; move a guest tab into the app.
        if (!isProtected) go();
      } catch {
        // No/invalid session: send a protected tab to login; leave a guest tab.
        if (isProtected) go();
      }
    }

    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", revalidateOnFocus);
    return () => {
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", revalidateOnFocus);
    };
  }, [router, variant]);

  return null;
}
