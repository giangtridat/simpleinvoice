import { defineConfig, devices } from "@playwright/test";

// Importing the auth helper first loads the local env (SANDBOX_USERNAME/PASSWORD)
// as a side effect, so `hasCredentials` below is computed from it.
import { STORAGE_STATE } from "./e2e/helpers/auth";

// Authenticated specs reuse a logged-in cookie captured once by the `setup`
// project. Without credentials there is nothing to capture, so device projects
// run credential-less (unauth redirects, client validation, security headers)
// and the authenticated describes skip themselves.
const hasCredentials = Boolean(process.env.SANDBOX_USERNAME && process.env.SANDBOX_PASSWORD);
// `storageState` must live inside `use`; `dependencies` is a top-level project key.
const authUse = hasCredentials ? { storageState: STORAGE_STATE } : {};
const authDeps: string[] = hasCredentials ? ["setup"] : [];

/**
 * Cross-browser + cross-device E2E matrix:
 *  - Engines: Chromium, Firefox, WebKit (Safari)
 *  - Devices: desktop 1280px, tablet (iPad), mobile (iPhone 14 / Pixel 7)
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // One prod server backs the whole matrix; cap workers so high core counts don't
  // overwhelm it (which showed up as load-induced timing flakes).
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  // A single prod server serves the whole matrix; a couple of retries absorb the
  // occasional load-induced timing flake (standard E2E practice).
  retries: process.env.CI ? 2 : 1,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    // A production build served over HTTPS (see e2e/https-server.mjs): the prod
    // build removes dev-server hydration lag on WebKit/mobile, and HTTPS lets the
    // `Secure` session cookie flow on every engine (WebKit drops it over http).
    baseURL: process.env.E2E_BASE_URL ?? "https://localhost:3443",
    ignoreHTTPSErrors: true, // self-signed localhost cert
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    // Logs in once and saves the storage state the device projects reuse.
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], ...authUse },
      dependencies: authDeps,
    },
    {
      name: "desktop-firefox",
      use: { ...devices["Desktop Firefox"], ...authUse },
      dependencies: authDeps,
    },
    {
      name: "desktop-webkit",
      use: { ...devices["Desktop Safari"], ...authUse },
      dependencies: authDeps,
    },
    { name: "tablet-ipad", use: { ...devices["iPad (gen 7)"], ...authUse }, dependencies: authDeps },
    { name: "mobile-iphone", use: { ...devices["iPhone 14"], ...authUse }, dependencies: authDeps },
    { name: "mobile-android", use: { ...devices["Pixel 7"], ...authUse }, dependencies: authDeps },
  ],
  webServer: {
    // Build once, then serve the production app over HTTPS (self-signed). Readiness
    // is probed against the public health endpoint (200) — the root path redirects
    // unauthenticated users to /login, which would never be "ready" for the probe.
    command: "pnpm build && NODE_ENV=production node e2e/https-server.mjs",
    url: "https://localhost:3443/api/health",
    ignoreHTTPSErrors: true,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
