import { test as setup } from "@playwright/test";

import { hasCredentials, login, STORAGE_STATE } from "./helpers/auth";

/**
 * Authenticate ONCE and persist the logged-in browser state. Every authenticated
 * spec reuses this via `storageState` (see playwright.config.ts) instead of
 * logging in per test — fast, and it doesn't hammer the sandbox login under the
 * 6-project parallel matrix. Skipped (with the whole authenticated suite) when
 * SANDBOX_USERNAME/SANDBOX_PASSWORD are absent.
 */
setup.skip(!hasCredentials, "Set SANDBOX_USERNAME/SANDBOX_PASSWORD to run authenticated E2E");

setup("authenticate once and save storage state", async ({ page }) => {
  await login(page);
  await page.context().storageState({ path: STORAGE_STATE });
});
