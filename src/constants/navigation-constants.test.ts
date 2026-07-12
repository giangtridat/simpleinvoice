// @vitest-environment node
import { describe, expect, it } from "vitest";

import { APP_ROUTES } from "./app-constants";
import { buildBreadcrumbs } from "./navigation-constants";

describe("buildBreadcrumbs", () => {
  it("builds a linked trail with the current page last (no href)", () => {
    expect(buildBreadcrumbs(APP_ROUTES.PROFILE)).toEqual([
      { label: "Invoices", href: APP_ROUTES.INVOICE_LIST },
      { label: "My profile", href: undefined },
    ]);
  });

  it("resolves a nested future route through its parent chain", () => {
    expect(buildBreadcrumbs(APP_ROUTES.INVOICE_CREATE)).toEqual([
      { label: "Invoices", href: APP_ROUTES.INVOICE_LIST },
      { label: "Create invoice", href: undefined },
    ]);
  });

  it("returns a single crumb for a top-level (home) route", () => {
    expect(buildBreadcrumbs(APP_ROUTES.INVOICE_LIST)).toEqual([
      { label: "Invoices", href: undefined },
    ]);
  });

  it("returns an empty trail for an unregistered route", () => {
    expect(buildBreadcrumbs("/nope")).toEqual([]);
  });
});
