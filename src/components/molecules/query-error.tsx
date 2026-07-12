import { Alert } from "@/components/atoms/alert";
import { Button } from "@/components/atoms/button";
import { parseBffError } from "@/libs/api-handler";

/**
 * Standard error state for a react-query screen: the safe, code-mapped message
 * plus a Retry action. Shared so every data screen fails the same way.
 */
export function QueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Alert>{parseBffError(error).message}</Alert>
      <Button type="button" variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
