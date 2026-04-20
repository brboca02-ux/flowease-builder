import { Skeleton } from "@/components/ui/skeleton";

export function CanvasSkeleton() {
  return (
    <div className="relative h-full w-full af-canvas">
      <div className="absolute left-[60px] top-[140px]">
        <Skeleton className="h-[88px] w-[240px] rounded-xl" />
      </div>
      <div className="absolute left-[380px] top-[140px]">
        <Skeleton className="h-[88px] w-[240px] rounded-xl" />
      </div>
      <div className="absolute left-[720px] top-[140px]">
        <Skeleton className="h-[88px] w-[240px] rounded-xl" />
      </div>
      <div className="absolute left-[1060px] top-[140px]">
        <Skeleton className="h-[88px] w-[240px] rounded-xl" />
      </div>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <line
          x1="320"
          y1="184"
          x2="380"
          y2="184"
          strokeDasharray="6 4"
          stroke="oklch(0.85 0.01 257)"
          strokeWidth="2"
        />
        <line
          x1="640"
          y1="184"
          x2="720"
          y2="184"
          strokeDasharray="6 4"
          stroke="oklch(0.85 0.01 257)"
          strokeWidth="2"
        />
        <line
          x1="980"
          y1="184"
          x2="1060"
          y2="184"
          strokeDasharray="6 4"
          stroke="oklch(0.85 0.01 257)"
          strokeWidth="2"
        />
      </svg>
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-xs text-muted-foreground">
        Carregando canvas...
      </div>
    </div>
  );
}
