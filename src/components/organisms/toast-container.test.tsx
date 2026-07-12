import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useToastStore } from "@/hooks/use-toast-store";

import { ToastContainer } from "./toast-container";

beforeEach(() => useToastStore.getState().clearToasts());
afterEach(() => vi.useRealTimers());

describe("ToastContainer", () => {
  it("renders no toast items when empty (but keeps the live region mounted)", () => {
    render(<ToastContainer />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders an error toast with role=alert", () => {
    render(<ToastContainer />);
    act(() => {
      useToastStore.getState().addToast({ message: "System error", variant: "error" });
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("System error");
  });

  it("stacks multiple distinct toasts (error assertive, success polite)", () => {
    render(<ToastContainer />);
    act(() => {
      useToastStore.getState().addToast({ message: "E1", variant: "error" });
      useToastStore.getState().addToast({ message: "S1", variant: "success" });
    });
    expect(screen.getByRole("alert")).toHaveTextContent("E1");
    expect(screen.getByText("S1")).toBeInTheDocument();
  });

  it("clears the pending timer when a toast is removed before it fires (no leak)", () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    render(<ToastContainer />);
    act(() => {
      useToastStore.getState().addToast({ message: "gone early", variant: "info", duration: 3000 });
    });
    act(() => useToastStore.getState().clearToasts()); // unmounts the item early
    expect(clearSpy).toHaveBeenCalled();
    // Advancing past the original duration must not throw or re-add anything.
    act(() => vi.advanceTimersByTime(5000));
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("pauses auto-dismiss while hovered (WCAG 2.2.1)", () => {
    vi.useFakeTimers();
    render(<ToastContainer />);
    act(() => {
      useToastStore.getState().addToast({ message: "hover me", variant: "info", duration: 3000 });
    });
    fireEvent.mouseEnter(screen.getByText("hover me").closest("div")!);
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText("hover me")).toBeInTheDocument(); // still there — paused
  });

  it("dismisses a toast when the close button is clicked", async () => {
    render(<ToastContainer />);
    act(() => {
      useToastStore.getState().addToast({ message: "Dismiss me", variant: "info" });
    });
    await userEvent.click(screen.getByRole("button", { name: /dismiss notification/i }));
    expect(screen.queryByText("Dismiss me")).not.toBeInTheDocument();
  });

  it("auto-dismisses after the toast duration", () => {
    vi.useFakeTimers();
    render(<ToastContainer />);
    act(() => {
      useToastStore.getState().addToast({ message: "temporary", variant: "info", duration: 3000 });
    });
    expect(screen.getByText("temporary")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByText("temporary")).not.toBeInTheDocument();
  });
});
