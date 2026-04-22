import { Shimmer } from "@/components/ui/shimmer";

/**
 * Skeleton mirroring DayTimeline / "Hoje" layout.
 * Vertical stack of post cards with hour gutter.
 */
export function DayTimelineSkeleton() {
  return (
    <div className="flex h-full flex-col bg-background" aria-busy="true">
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <Shimmer className="h-6 w-48" />
        <Shimmer className="h-8 w-28" />
      </div>
      <div className="flex-1 overflow-hidden p-4">
        <div className="mx-auto max-w-3xl space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-start gap-3">
              <Shimmer className="mt-2 h-3 w-12 shrink-0" />
              <div className="flex-1 space-y-2 rounded-lg border border-border bg-card p-3">
                <div className="flex items-center justify-between">
                  <Shimmer className="h-4 w-32" />
                  <Shimmer className="h-5 w-16" />
                </div>
                <Shimmer className="h-3 w-full" />
                <Shimmer className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
