import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Reusable error state for failed queries.
 * Renders a friendly message + retry button. Mirrors the visual tone
 * used across the agenda routes (destructive accent, centered).
 */
export function QueryErrorState({
  title = "Não conseguimos carregar agora",
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="grid place-items-center px-4 py-10"
    >
      <div className="max-w-md rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
        <div className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-destructive/10">
          <AlertTriangle className="size-5 text-destructive" />
        </div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {message && (
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        )}
        {onRetry && (
          <Button
            size="sm"
            variant="outline"
            className="mt-4"
            onClick={onRetry}
          >
            <RefreshCw className="mr-1.5 size-3.5" />
            Tentar novamente
          </Button>
        )}
      </div>
    </div>
  );
}
