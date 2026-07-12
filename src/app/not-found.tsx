import Link from "next/link";

import { StatusLayout } from "@/components/templates/status-layout";

/** 404 page. Shown to authenticated users hitting an unknown route (the proxy
 *  redirects unauthenticated users to /login before this renders). */
export default function NotFound() {
  return (
    <StatusLayout
      code="404"
      title="Page not found"
      description="The page you're looking for doesn't exist or has moved."
      action={
        <Link
          href="/"
          className="rounded-md text-sm font-medium text-indigo-600 hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          Go back home
        </Link>
      }
    />
  );
}
