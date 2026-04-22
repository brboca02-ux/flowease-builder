import { Shimmer } from "@/components/ui/shimmer";

/**
 * Skeleton mirroring settings/templates card layout.
 * 3 stacked cards with header + 4 input rows each.
 */
export function SettingsCardSkeleton() {
  return (
    <div className="h-full overflow-y-auto bg-background p-4" aria-busy="true">
      <div className="mx-auto max-w-3xl space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between">
              <Shimmer className="h-5 w-40" />
              <Shimmer className="h-4 w-24" />
            </div>
            <div className="space-y-2">
              <Shimmer className="h-3 w-20" />
              <Shimmer className="h-9 w-full" />
            </div>
            <div className="space-y-2">
              <Shimmer className="h-3 w-24" />
              <Shimmer className="h-9 w-full" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Shimmer className="h-3 w-16" />
                <Shimmer className="h-9 w-full" />
              </div>
              <div className="space-y-2">
                <Shimmer className="h-3 w-16" />
                <Shimmer className="h-9 w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
