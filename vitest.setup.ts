import "@testing-library/jest-dom/vitest";

import { vi } from "vitest";

// jsdom does not implement scrolling; stub it so components that scroll on error
// (e.g. the create-invoice form) don't emit "Not implemented" noise in tests.
// Guarded because node-environment suites run this setup too (no `window` there).
if (typeof window !== "undefined") {
  window.scrollTo = vi.fn();
}
