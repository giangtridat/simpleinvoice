import { expect, test, type Page } from "@playwright/test";

import { hasCredentials } from "./helpers/auth";

/** Fills every required create-invoice field with a valid value. */
async function fillValidInvoice(page: Page, description: string): Promise<void> {
  await page.getByLabel("Invoice description", { exact: true }).fill(description);
  await page.getByLabel("First name", { exact: true }).fill("Archie");
  await page.getByLabel("Last name", { exact: true }).fill("Giang");
  await page.getByLabel("Email", { exact: true }).fill("e2e@example.com");
  await page.getByLabel("Mobile number", { exact: true }).fill("+6591234567");
  await page.getByLabel("Premise / street", { exact: true }).fill("10 High Street");
  await page.getByLabel("City", { exact: true }).fill("London");
  await page.getByLabel("State / county", { exact: true }).fill("London");
  await page.getByLabel("Country code", { exact: true }).fill("GB");
  await page.getByLabel("Postcode", { exact: true }).fill("SW1A 1AA");
  await page.getByLabel("Account name", { exact: true }).fill("Simple Invoice Ltd");
  await page.getByLabel("Account number", { exact: true }).fill("12345678");
  await page.getByLabel("Sort code", { exact: true }).fill("090101");
  await page.getByLabel("Item name", { exact: true }).fill("Consulting");
  await page.getByLabel("Item description", { exact: true }).fill("One engagement");
  await page.getByLabel("Rate", { exact: true }).fill("100.25");
}

/**
 * Create-invoice flow: reach the form, exercise client validation, and submit a
 * valid single-line-item invoice end-to-end (BFF → invoice-service). The happy
 * path creates a real sandbox invoice, so it is gated on credentials.
 */
test.describe("create invoice", () => {
  test.skip(!hasCredentials, "Set SANDBOX_USERNAME/SANDBOX_PASSWORD to run authenticated E2E");

  // Reuse the logged-in storage state; just open the form.
  test.beforeEach(async ({ page }) => {
    await page.goto("/invoices/create");
    await expect(page.getByRole("heading", { name: "Create invoice" })).toBeVisible();
  });

  test("blocks an empty submit, shows the summary + field errors, does not navigate", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Create invoice" }).click();
    await expect(page).toHaveURL(/\/invoices\/create/);
    // The summary Alert (role="alert") — matched by its text to avoid Next's
    // route-announcer, which also has role="alert".
    await expect(
      page.getByText("Please correct the highlighted fields and try again."),
    ).toBeVisible();
    await expect(page.getByText("Invoice description is required.")).toBeVisible();
    await expect(page.getByLabel("Invoice description", { exact: true })).toBeFocused();
  });

  test("validates a bad email inline", async ({ page }) => {
    await page.getByLabel("Email", { exact: true }).fill("not-an-email");
    await page.getByRole("button", { name: "Create invoice" }).click();
    await expect(page.getByText(/valid email/i)).toBeVisible();
  });

  test("rejects a non-numeric rate", async ({ page }) => {
    // type=number blocks letters, so drive an invalid amount the browser allows.
    await page.getByLabel("Rate", { exact: true }).fill("1.999");
    await page.getByRole("button", { name: "Create invoice" }).click();
    await expect(page.getByText(/valid amount/i)).toBeVisible();
  });

  test("auto-formats the sort code as NN-NN-NN while typing (max 6 digits)", async ({ page }) => {
    const sortCode = page.getByLabel("Sort code", { exact: true });
    await sortCode.fill("09010199");
    await expect(sortCode).toHaveValue("09-01-01");
  });
});

/**
 * The full happy-path journey a reviewer walks: from the invoice list, open the
 * create form via its CTA → fill a valid invoice → submit → land back on the list
 * with a success confirmation. Creates a real sandbox invoice (gated).
 *
 * NOTE on login: the real login → invoice-list step is exercised (and asserted)
 * by the `setup` project via the shared `login()` helper, and the login form's
 * negative paths by auth.spec.ts. This journey reuses that logged-in state, so it
 * is the ONE authenticated test doing a fresh login is avoided — a second
 * concurrent login for the single shared sandbox user races the sandbox and
 * flakes under the parallel matrix (it passes serially).
 */
test.describe("end-to-end journey", () => {
  test.skip(!hasCredentials, "Set SANDBOX_USERNAME/SANDBOX_PASSWORD to run authenticated E2E");

  test("list → create invoice via the CTA → back to the list with a success toast", async ({
    page,
  }) => {
    await page.goto("/invoices");
    // Scope to the list section so the CTA (not the nav link of the same name) is used.
    await page
      .getByRole("region", { name: "Invoices" })
      .getByRole("link", { name: "Create invoice" })
      .click();
    await expect(page).toHaveURL(/\/invoices\/create/);

    await fillValidInvoice(page, `E2E journey ${`${Date.now()}`.slice(-6)}`);
    await page.getByRole("button", { name: "Create invoice" }).click();

    await page.waitForURL("**/invoices");
    await expect(page.getByText(/invoice created successfully/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();
  });
});
