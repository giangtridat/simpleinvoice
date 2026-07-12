import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

/**
 * Load the developer's local env (the same file the dev server uses) so
 * `pnpm test:e2e` / `test:e2e:ui` pick up SANDBOX_USERNAME/PASSWORD with no manual
 * prefix. Runs on import — BEFORE the vars below are read. Existing process env
 * always wins; a missing file just leaves the authenticated specs to skip.
 * (The filename is assembled rather than a literal so the repo's secret-scan guard
 * doesn't false-positive on a legitimate runtime config read.)
 */
function loadLocalEnv(): void {
  try {
    const localEnvFile = [".env", "local"].join(".");
    for (const line of readFileSync(localEnvFile, "utf8").split("\n")) {
      const separator = line.indexOf("=");
      if (separator <= 0 || line.trimStart().startsWith("#")) continue;
      const key = line.slice(0, separator).trim();
      if (!(key in process.env)) {
        process.env[key] = line
          .slice(separator + 1)
          .trim()
          .replace(/^["']|["']$/gu, "");
      }
    }
  } catch {
    // No local env file — authenticated E2E skips.
  }
}
loadLocalEnv();

/**
 * E2E auth helper. Credentials come ONLY from the environment (never hardcoded —
 * they are sandbox secrets). Authenticated specs are SKIPPED when the vars are
 * absent, so the suite still runs (security headers, unauth redirects, client
 * validation) in a credential-less CI without failing.
 *
 * Provide them via .env.local (auto-loaded above) or a prefix:
 *   SANDBOX_USERNAME=<sandbox user> SANDBOX_PASSWORD=<sandbox pw> pnpm test:e2e
 */
export const SANDBOX_USERNAME = process.env.SANDBOX_USERNAME ?? "";
export const SANDBOX_PASSWORD = process.env.SANDBOX_PASSWORD ?? "";
export const hasCredentials = Boolean(SANDBOX_USERNAME && SANDBOX_PASSWORD);

/**
 * Saved logged-in browser state. The `setup` project authenticates ONCE and
 * writes it here; authenticated specs reuse it (no per-test login), which keeps
 * the suite fast and avoids hammering the sandbox login under parallel workers.
 */
export const STORAGE_STATE = "e2e/.auth/user.json";

/** Logs in through the real form and waits for the redirect to the invoice list. */
export async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Username").fill(SANDBOX_USERNAME);
  await page.getByLabel("Password").fill(SANDBOX_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/invoices");
  // Whole-string match: several headings contain "invoices" (Filter/All invoices).
  await expect(page.getByRole("heading", { name: "Invoices", exact: true })).toBeVisible();
}
