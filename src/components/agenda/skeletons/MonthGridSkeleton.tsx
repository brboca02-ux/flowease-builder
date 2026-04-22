import { Shimmer } from "@/components/ui/shimmer";

/**
 * Skeleton that mirrors MonthGrid layout (7 columns × 6 rows).
 * Same border-radius, gap, and aspect-ratio as real cells — zero CLS.
 */
export function MonthGridSkeleton() {
  return (
    <div className="flex h-full flex-col bg-background" aria-busy="true">
      {/* Toolbar mock */}
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <Shimmer className="h-8 w-8" />
          <Shimmer className="h-8 w-16" />
          <Shimmer className="h-8 w-8" />
          <Shimmer className="ml-2 h-6 w-32" />
        </div>
        <div className="flex items-center gap-2">
          <Shimmer className="h-8 w-32" />
          <Shimmer className="h-8 w-28" />
        </div>
      </div>

      {/* Grid mock */}
      <div className="flex-1 overflow-hidden p-3">
        <div className="grid h-full grid-cols-7 gap-1.5">
          {Array.from({ length: 42 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[88px] flex-col gap-1.5 rounded-lg border border-border bg-card p-2"
            >
              <Shimmer className="h-3 w-6" />
              {i % 3 === 0 && <Shimmer className="h-3 w-full" />}
              {i % 5 === 0 && <Shimmer className="h-3 w-3/4" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
