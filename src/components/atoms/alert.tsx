import type { ReactNode } from "react";

interface AlertProps {
  variant?: "error" | "success";
  children: ReactNode;
}

/** Inline status message. `error` uses role="alert" so screen readers announce it. */
export function Alert({ variant = "error", children }: AlertProps) {
  const styles =
    variant === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-green-200 bg-green-50 text-green-800";

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`rounded-md border px-3 py-2 text-sm ${styles}`}
    >
      {children}
    </div>
  );
}
