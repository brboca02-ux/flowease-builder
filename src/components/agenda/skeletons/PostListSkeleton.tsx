import { Shimmer } from "@/components/ui/shimmer";

/**
 * Skeleton for vertical list of post cards.
 * Used in: Aprovação, Rascunhos, Fila (when isLoading).
 */
export function PostListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-start gap-3 rounded-lg border border-border bg-card p-4"
        >
          <Shimmer className="size-16 shrink-0 rounded-md" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <Shimmer className="h-5 w-20 rounded-full" />
              <Shimmer className="h-5 w-24 rounded-full" />
              <Shimmer className="h-3 w-32" />
            </div>
            <Shimmer className="h-4 w-2/3" />
            <Shimmer className="h-3 w-full" />
            <Shimmer className="h-3 w-5/6" />
            <div className="flex items-center gap-2 pt-1">
              <Shimmer className="h-7 w-20 rounded-md" />
              <Shimmer className="h-7 w-20 rounded-md" />
              <Shimmer className="h-7 w-24 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
