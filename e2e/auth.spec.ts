import { expect, test } from "@playwright/test";

import { hasCredentials } from "./helpers/auth";

/**
 * Auth flow across the browser/device matrix. The unauthenticated + client-
 * validation checks need no credentials; the real login is gated on
 * SANDBOX_USERNAME/SANDBOX_PASSWORD (see helpers/auth.ts).
 */

// These describes exercise the logged-OUT / login-form behavior, so they must
// NOT inherit the project's saved logged-in state.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("unauthenticated access", () => {
  test("redirects a protected route to /login", async ({ page }) => {
    await page.goto("/invoices");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  });

  test("redirects the create page to /login", async ({ page }) => {
    await page.goto("/invoices/create");
    await expect(page).toHaveURL(/\/login/);
  });

  test("shows client-side validation and does not submit an empty login", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    // Stays on /login; required-field errors are surfaced (no network call fired).
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(/username is required/i)).toBeVisible();
    await expect(page.getByText(/password is required/i)).toBeVisible();
  });
});

test.describe("authenticated login", () => {
  test.skip(!hasCredentials, "Set SANDBOX_USERNAME/SANDBOX_PASSWORD to run the real login flow");

  // NOTE: the successful login → invoice-list step is covered by the end-to-end
  // journey (invoice-create.spec.ts), which is the ONLY test that logs the sandbox
  // user in during the parallel phase — a second concurrent same-user login races
  // the shared sandbox and flakes. This uses a DIFFERENT (invalid) username, so it
  // doesn't contend for that user's tokens.
  test("rejects invalid credentials with a generic error (no enumeration)", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Username").fill("00000000000");
    await page.getByLabel("Password").fill("wrong-password-value");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login/);
    // Generic message — must not reveal whether the user exists.
    await expect(page.getByText(/invalid|incorrect|try again/i)).toBeVisible();
  });
});
