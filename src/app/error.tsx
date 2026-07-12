"use client";

import { useEffect } from "react";

import { Button } from "@/components/atoms/button";
import { StatusLayout } from "@/components/templates/status-layout";
import { logger } from "@/libs/logger";

/**
 * Route-segment error boundary. Catches render/runtime errors in a page and
 * offers a retry. The raw error is NOT shown to the user (no internal detail);
 * it goes to the redacting logger, not console directly.
 */
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    logger.error("Route error boundary caught an error", { message: error.message });
  }, [error]);

  return (
    <StatusLayout
      title="Something went wrong"
      description="An unexpected error occurred. Please try again."
      action={
        <div className="w-40">
          <Button onClick={reset}>Try again</Button>
        </div>
      }
    />
  );
}
