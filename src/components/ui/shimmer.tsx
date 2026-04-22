import { cn } from "@/lib/utils";

/**
 * Shimmer placeholder block for loading states.
 * Uses a CSS-only animated gradient — no framer-motion overhead.
 * Accessible: announces "Carregando" to screen readers.
 */
export function Shimmer({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn(
        "relative overflow-hidden rounded-md bg-muted/60",
        "before:absolute before:inset-0 before:-translate-x-full",
        "before:animate-[af-shimmer_1.4s_linear_infinite]",
        "before:bg-gradient-to-r before:from-transparent before:via-foreground/5 before:to-transparent",
        className,
      )}
      {...props}
    >
      <span className="sr-only">Carregando</span>
    </div>
  );
}
