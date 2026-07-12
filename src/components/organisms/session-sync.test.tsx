import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTH_SYNC_STORAGE_KEY } from "@/constants/app-constants";

import { SessionSync } from "./session-sync";

const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, refresh: vi.fn() }),
}));

afterEach(() => {
  replaceMock.mockReset();
});

function fireStorage(newValue: string, key = AUTH_SYNC_STORAGE_KEY) {
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
}

describe("SessionSync", () => {
  describe("protected (authenticated pages)", () => {
    it("redirects to /login when another tab logs out", () => {
      render(<SessionSync variant="protected" />);
      fireStorage("logout:1700000000000");
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });

    it("ignores a login event and unrelated keys", () => {
      render(<SessionSync variant="protected" />);
      fireStorage("login:1");
      fireStorage("logout:1", "other-key");
      expect(replaceMock).not.toHaveBeenCalled();
    });
  });

  describe("guest (/login page)", () => {
    it("redirects to /invoices when another tab logs in", () => {
      render(<SessionSync variant="guest" />);
      fireStorage("login:1700000000000");
      expect(replaceMock).toHaveBeenCalledWith("/invoices");
    });

    it("ignores a logout event", () => {
      render(<SessionSync variant="guest" />);
      fireStorage("logout:1");
      expect(replaceMock).not.toHaveBeenCalled();
    });
  });
});
