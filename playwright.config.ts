import { defineConfig, devices } from "@playwright/test";

/**
 * Cross-browser + cross-device E2E matrix:
 *  - Engines: Chromium, Firefox, WebKit (Safari)
 *  - Devices: desktop 1280px, tablet (iPad), mobile (iPhone 14 / Pixel 7)
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "desktop-webkit", use: { ...devices["Desktop Safari"] } },
    { name: "tablet-ipad", use: { ...devices["iPad (gen 7)"] } },
    { name: "mobile-iphone", use: { ...devices["iPhone 14"] } },
    { name: "mobile-android", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm dev",
    // Readiness is probed against the public health endpoint (200). The root
    // path redirects unauthenticated users to /login, which would never be
    // "ready" for the probe.
    url: "http://localhost:3000/api/health",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
