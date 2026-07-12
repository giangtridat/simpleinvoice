import { redirect } from "next/navigation";

import { APP_ROUTES } from "@/constants/app-constants";

/**
 * Root route. Unauthenticated users never reach here (the proxy redirects them
 * to /login); an authenticated user landing on "/" is sent to the invoice list,
 * which is the application's home screen after login. The list page itself is
 * implemented in Phase 2.
 */
export default function RootPage(): never {
  redirect(APP_ROUTES.INVOICE_LIST);
}
