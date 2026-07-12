import { expect, test } from "@playwright/test";

import { hasCredentials } from "./helpers/auth";

/**
 * Invoice-list data management: search, filter, sort, paginate. All state lives
 * in the URL, so each control is asserted through the resulting query string
 * (shareable/bookmarkable) as well as the visible UI. Reuses the logged-in
 * storage state (see the `setup` project); gated on credentials.
 */
test.describe("invoice list", () => {
  test.skip(!hasCredentials, "Set SANDBOX_USERNAME/SANDBOX_PASSWORD to run authenticated E2E");

  test.beforeEach(async ({ page }) => {
    await page.goto("/invoices");
    await expect(page.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();
  });

  test("filters by status and reflects it in the URL (resets to page 1)", async ({ page }) => {
    await page.getByLabel("Status").selectOption("Paid");
    await expect(page).toHaveURL(/[?&]status=Paid/);
    await expect(page).not.toHaveURL(/pageNum=[2-9]/);
  });

  test("searches by invoice number via the URL keyword", async ({ page }) => {
    await page.getByPlaceholder("Invoice number…").fill("INV");
    await expect(page).toHaveURL(/[?&]keyword=INV/, { timeout: 5_000 });
  });

  test("sorts by the Due column header (desktop/tablet table)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.startsWith("mobile"), "column headers are desktop/tablet only");
    // "Due" (DUE_DATE) ≠ the default sort field, so it surfaces in the URL. The
    // default ordering (DESCENDING) is omitted; direction-toggle is unit-tested.
    await page.getByRole("button", { name: "Due" }).click();
    await expect(page).toHaveURL(/sortBy=DUE_DATE/);
  });

  test("clears all filters in one click", async ({ page }) => {
    await page.getByLabel("Status").selectOption("Paid");
    await expect(page).toHaveURL(/status=Paid/);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page).not.toHaveURL(/status=Paid/);
  });

  test("a deliberate browser reload starts a fresh session (filters cleared)", async ({
    page,
  }, testInfo) => {
    // The reload-reset keys off `PerformanceNavigationTiming.type === "reload"`,
    // which Firefox does not report on a programmatic reload (so the reset doesn't
    // fire there). Verified on Chromium/WebKit/mobile; skipped on Firefox.
    test.skip(testInfo.project.name.includes("firefox"), "Firefox omits the reload navigation type");
    await page.getByLabel("Status").selectOption("Due");
    await expect(page).toHaveURL(/status=Due/);
    await page.reload();
    // By design, F5/Cmd+R clears search/filter/sort/page (client nav preserves them).
    await expect(page).toHaveURL(/\/invoices$/);
    await expect(page.getByLabel("Status")).toHaveValue("");
  });

  test("pages forward and reflects pageNum in the URL", async ({ page }) => {
    const nextButton = page.getByRole("button", { name: "Next page" });
    // The sandbox holds many invoices, so a second page exists.
    await expect(nextButton).toBeEnabled();
    await nextButton.click();
    await expect(page).toHaveURL(/[?&]pageNum=2/);
  });

  test("ignores an out-of-whitelist status in a hand-crafted URL (no crash)", async ({ page }) => {
    await page.goto("/invoices?status=NotAStatus");
    // The whitelist drops the bad value → the list still renders, unfiltered.
    await expect(page.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();
    await expect(page.getByLabel("Status")).toHaveValue("");
  });
});
