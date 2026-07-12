"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useState, type ReactNode } from "react";

import { ToastContainer } from "@/components/organisms/toast-container";
import { APP_ROUTES } from "@/constants/app-constants";
import { HTTP_STATUS } from "@/constants/http-constants";
import { notifyError } from "@/hooks/use-toast-store";
import { parseBffError } from "@/libs/api-handler";
import { shouldSuppressErrorToast } from "@/libs/query-meta";

/** A 401 means the session is gone → redirect (handled separately from the toast). */
function isSessionExpired(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === HTTP_STATUS.UNAUTHORIZED;
}

/**
 * Global handler for EVERY failed BFF query/mutation.
 *  - 401 (session gone/expired) → hard-navigate to /login. No toast — the redirect
 *    is the feedback. Guarded so we don't loop while already on /login. (The dead
 *    cookie is cleared by the BFF data route via callWithSession/clearSession, not
 *    here — the proxy trusts a still-decryptable cookie, so clearing must happen
 *    server-side; see lesson L9.)
 *  - Any other error → a toast with the safe, code-mapped message from the
 *    registry (e.g. a 500 shows the system-error copy, a 429 the rate-limit copy),
 *    UNLESS the query/mutation renders its own inline error (opts out via
 *    `meta: SUPPRESS_ERROR_TOAST`) — that avoids surfacing the same failure twice.
 * Global, so every current/future screen gets consistent error feedback with no
 * per-screen wiring.
 */
export function handleApiError(error: unknown, meta?: unknown): void {
  if (isSessionExpired(error)) {
    if (typeof window !== "undefined" && window.location.pathname !== APP_ROUTES.LOGIN) {
      // Carry a reason so /login can explain WHY the user landed there.
      window.location.assign(`${APP_ROUTES.LOGIN}?reason=session_expired`);
    }
    return;
  }
  if (shouldSuppressErrorToast(meta)) return;
  notifyError(parseBffError(error).message);
}

/**
 * Client-side providers (react-query). A single QueryClient per browser session,
 * created lazily so it isn't shared across requests on the server.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => handleApiError(error, query.meta),
        }),
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => handleApiError(error, mutation.meta),
        }),
        defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ToastContainer />
    </QueryClientProvider>
  );
}
