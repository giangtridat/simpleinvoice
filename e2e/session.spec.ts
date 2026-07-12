import { expect, test } from "@playwright/test";

import { hasCredentials } from "./helpers/auth";

/**
 * Session lifecycle abnormal cases: an expired/invalid session cookie, and
 * cross-tab logout propagation. Reuses the logged-in storage state; gated on
 * credentials.
 */
test.describe("session lifecycle", () => {
  test.skip(!hasCredentials, "Set SANDBOX_USERNAME/SANDBOX_PASSWORD to run authenticated E2E");

  test("a lost/expired session bounces the next navigation to /login", async ({ page, context }) => {
    await page.goto("/invoices");
    await expect(page.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();

    // Drop the session cookie → the server can no longer open a session (the same
    // outcome as an expired/invalid one). The proxy must treat it as logged out.
    await context.clearCookies();
    await page.goto("/invoices");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  });

  test("logging out in one tab signs the OTHER tab out (cross-tab sync)", async ({
    context,
    browserName,
  }) => {
    // Cross-tab sync fires on the `storage` event; WebKit does not propagate it
    // between pages of the same context under automation. Verified on
    // Chromium/Firefox (the feature itself works in a real Safari).
    test.skip(browserName === "webkit", "WebKit omits cross-page storage events under automation");
    const tabOne = await context.newPage();
    await tabOne.goto("/invoices");
    await expect(tabOne.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();

    const tabTwo = await context.newPage();
    await tabTwo.goto("/invoices");
    await expect(tabTwo.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();

    // Sign out in tab one.
    await tabOne.getByRole("button", { name: "Sign out" }).click();
    await expect(tabOne).toHaveURL(/\/login/);

    // Tab two must follow via the cross-tab storage-event hard navigation.
    await expect(tabTwo).toHaveURL(/\/login/, { timeout: 10_000 });

    await tabOne.close();
    await tabTwo.close();
  });
});
