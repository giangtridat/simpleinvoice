// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";

import { notifyError, notifySuccess, useToastStore } from "./use-toast-store";

beforeEach(() => useToastStore.getState().clearToasts());

describe("useToastStore", () => {
  it("adds a toast and returns its id", () => {
    const id = useToastStore.getState().addToast({ message: "hi", variant: "info" });
    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ id, message: "hi", variant: "info" });
  });

  it("applies a longer default duration for errors than confirmations", () => {
    notifyError("bad");
    notifySuccess("good");
    const [err, ok] = useToastStore.getState().toasts;
    expect(err.variant).toBe("error");
    expect(ok.variant).toBe("success");
    expect(err.duration).toBeGreaterThan(ok.duration);
  });

  it("de-duplicates an identical active toast (no stacking on repeated failures)", () => {
    const first = notifyError("Same error");
    const second = notifyError("Same error");
    expect(first).toBe(second);
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it("dismisses a toast by id", () => {
    const id = notifyError("gone soon");
    useToastStore.getState().dismissToast(id);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});
