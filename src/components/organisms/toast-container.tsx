"use client";

import { useEffect, useState } from "react";

import { type Toast, useToastStore } from "@/hooks/use-toast-store";

const VARIANT_STYLES: Record<Toast["variant"], string> = {
  error: "border-red-300 bg-red-50 text-red-800",
  success: "border-green-300 bg-green-50 text-green-800",
  info: "border-zinc-300 bg-white text-zinc-800",
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const { id, message, variant, duration } = toast;
  // Pause auto-dismiss while the user is hovering or has focus inside the toast
  // (WCAG 2.2.1 Timing Adjustable) — the timer only runs when not paused.
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, paused, onDismiss]);

  return (
    <div
      // Each toast is its OWN live region: errors interrupt (assertive alert),
      // success/info wait their turn (polite status). The wrapper is NOT a live
      // region, so an assertive toast isn't nested in a polite one (double-announce).
      role={variant === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-md ${VARIANT_STYLES[variant]}`}
    >
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={() => onDismiss(id)}
        aria-label="Dismiss notification"
        className="-mt-1 -mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-sm text-lg leading-none opacity-70 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        ×
      </button>
    </div>
  );
}

/**
 * Global toast host. Fixed BOTTOM-right (bottom-center on mobile) so it never
 * overlaps the top header/controls. The wrapper is always mounted and is the
 * polite live region (so success/info toasts announce reliably); it is
 * click-through (`pointer-events-none`) and each toast re-enables pointer events.
 */
export function ToastContainer() {
  const toasts = useToastStore((state) => state.toasts);
  const dismissToast = useToastStore((state) => state.dismissToast);

  return (
    <div
      // Positioning container only — NOT a live region. Each ToastItem carries its
      // own role (alert/status) so announcements aren't doubled by a wrapping region.
      role="region"
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      <div className="flex w-full max-w-sm flex-col gap-2">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </div>
  );
}
