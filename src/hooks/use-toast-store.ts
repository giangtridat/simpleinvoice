"use client";

import { create } from "zustand";

export type ToastVariant = "error" | "success" | "info";

export interface Toast {
  id: string;
  message: string;
  variant: ToastVariant;
  /** Auto-dismiss delay in ms. */
  duration: number;
}

interface NewToast {
  message: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastState {
  toasts: Toast[];
  addToast: (toast: NewToast) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

/** Errors linger longer than confirmations so the user can read/act on them. */
const DEFAULT_DURATION_MS: Record<ToastVariant, number> = {
  error: 7000,
  success: 4000,
  info: 5000,
};

/** Hard cap on visible toasts — a burst of distinct errors drops the oldest. */
const MAX_TOASTS = 4;

let toastCounter = 0;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  addToast: ({ message, variant = "info", duration }) => {
    // De-duplicate: a repeated identical toast (e.g. a refetch failing twice)
    // shouldn't stack — reuse the existing one instead of spamming the corner.
    const existing = get().toasts.find((t) => t.message === message && t.variant === variant);
    if (existing) return existing.id;

    toastCounter += 1;
    const id = `toast-${toastCounter}`;
    const toast: Toast = {
      id,
      message,
      variant,
      duration: duration ?? DEFAULT_DURATION_MS[variant],
    };
    set((state) => ({ toasts: [...state.toasts, toast].slice(-MAX_TOASTS) }));
    return id;
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  clearToasts: () => set({ toasts: [] }),
}));

/**
 * Imperative helpers for NON-React callers (e.g. the react-query cache error
 * handlers, which run outside the component tree). Inside components, prefer the
 * `useToastStore` hook.
 */
export function notifyError(message: string): string {
  return useToastStore.getState().addToast({ message, variant: "error" });
}
export function notifySuccess(message: string): string {
  return useToastStore.getState().addToast({ message, variant: "success" });
}
