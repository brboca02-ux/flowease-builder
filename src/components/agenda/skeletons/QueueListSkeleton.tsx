import { Shimmer } from "@/components/ui/shimmer";

/**
 * Skeleton for the chronological queue (agenda/fila).
 * Mirrors QueueCard layout with timeline gutter.
 */
export function QueueListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="relative space-y-2" aria-busy="true">
      <span
        className="pointer-events-none absolute left-[31px] top-2 bottom-2 w-px bg-border/40"
        aria-hidden
      />
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
        >
          <Shimmer className="size-8 shrink-0 rounded-full" />
          <Shimmer className="size-12 shrink-0 rounded-md" />
          <div className="flex-1 space-y-2">
            <Shimmer className="h-4 w-1/2" />
            <Shimmer className="h-3 w-1/3" />
          </div>
          <div className="flex flex-col gap-1">
            <Shimmer className="h-6 w-6 rounded-md" />
            <Shimmer className="h-6 w-6 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
