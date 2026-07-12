import Link from "next/link";

import type { BreadcrumbItem } from "@/constants/navigation-constants";

/**
 * Accessible breadcrumb trail (`nav > ol`). The final crumb is rendered as plain
 * text with `aria-current="page"`; earlier crumps are links. Separators are
 * decorative (`aria-hidden`). Render nothing for a single/empty trail — a lone
 * "current page" crumb is noise.
 */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  if (items.length < 2) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-zinc-500">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="focus-ring rounded-sm hover:text-zinc-900 hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={isLast ? "font-medium text-zinc-900" : undefined}
                  aria-current={isLast ? "page" : undefined}
                >
                  {item.label}
                </span>
              )}
              {!isLast ? (
                <span aria-hidden className="text-zinc-300 select-none">
                  /
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
