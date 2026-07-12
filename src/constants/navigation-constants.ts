/**
 * Navigation metadata — the single source of truth for breadcrumb trails.
 *
 * To give a NEW page a breadcrumb, add one entry here (its label + parent route);
 * `buildBreadcrumbs` walks the parent chain automatically, and the page just
 * passes its `currentRoute` to `DashboardLayout`. No per-page trail wiring.
 */
import { APP_ROUTES } from "./app-constants";

/** One node in a breadcrumb trail. The current page has no `href` (not a link). */
export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface RouteMeta {
  /** Human label shown in the breadcrumb. Static presentational copy → lives here. */
  label: string;
  /** Parent route whose crumb precedes this one. Omit for a top-level (home) route. */
  parent?: string;
}

/** Route → { label, parent }. Extend this when adding a page. */
export const ROUTE_META: Record<string, RouteMeta> = {
  [APP_ROUTES.INVOICE_LIST]: { label: "Invoices" },
  [APP_ROUTES.PROFILE]: { label: "My profile", parent: APP_ROUTES.INVOICE_LIST },
  [APP_ROUTES.INVOICE_CREATE]: { label: "Create invoice", parent: APP_ROUTES.INVOICE_LIST },
};

/**
 * Builds the breadcrumb trail for a route by walking its parent chain. The last
 * item (the current page) has no `href`. A route with no parent yields a single
 * crumb, which `Breadcrumbs` renders as nothing (a lone crumb is noise).
 */
export function buildBreadcrumbs(route: string): BreadcrumbItem[] {
  const chain: string[] = [];
  const seen = new Set<string>(); // guard against a mis-configured parent cycle
  let current: string | undefined = route;
  while (current && ROUTE_META[current] && !seen.has(current)) {
    seen.add(current);
    chain.unshift(current);
    current = ROUTE_META[current].parent;
  }
  return chain.map((routeKey, index) => ({
    label: ROUTE_META[routeKey].label,
    href: index < chain.length - 1 ? routeKey : undefined,
  }));
}
