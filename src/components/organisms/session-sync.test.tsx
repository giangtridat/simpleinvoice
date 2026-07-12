import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTH_SYNC_STORAGE_KEY } from "@/constants/app-constants";

import { SessionSync } from "./session-sync";

const assignMock = vi.fn();

beforeEach(() => {
  assignMock.mockReset();
  // SessionSync does a HARD navigation via window.location.assign (not the Next
  // router) so the cross-tab cookie change can't be masked by the Router Cache.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { pathname: "/", assign: assignMock },
  });
});
afterEach(() => vi.clearAllMocks());

function fireStorage(newValue: string, key = AUTH_SYNC_STORAGE_KEY) {
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
}

describe("SessionSync", () => {
  describe("protected (authenticated pages)", () => {
    it("hard-navigates to /login when another tab logs out", () => {
      render(<SessionSync variant="protected" />);
      fireStorage("logout:1700000000000");
      expect(assignMock).toHaveBeenCalledWith("/login");
    });

    it("ignores a login event and unrelated keys", () => {
      render(<SessionSync variant="protected" />);
      fireStorage("login:1");
      fireStorage("logout:1", "other-key");
      expect(assignMock).not.toHaveBeenCalled();
    });
  });

  describe("guest (/login page)", () => {
    it("hard-navigates to /invoices when another tab logs in", () => {
      render(<SessionSync variant="guest" />);
      fireStorage("login:1700000000000");
      expect(assignMock).toHaveBeenCalledWith("/invoices");
    });

    it("ignores a logout event", () => {
      render(<SessionSync variant="guest" />);
      fireStorage("logout:1");
      expect(assignMock).not.toHaveBeenCalled();
    });

    it("does not navigate when already on the target path (no loop)", () => {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: { pathname: "/invoices", assign: assignMock },
      });
      render(<SessionSync variant="guest" />);
      fireStorage("login:1700000000000");
      expect(assignMock).not.toHaveBeenCalled();
    });
  });
});
