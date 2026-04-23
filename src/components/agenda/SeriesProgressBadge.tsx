import { useSeriesById } from "@/lib/agenda-api";
import { cn } from "@/lib/utils";

/**
 * Badge "DIA X/30" + barra de progresso da série.
 * Renderiza nada se o post não estiver vinculado a uma série.
 */
export function SeriesProgressBadge({
  seriesId,
  seriesDay,
  className,
}: {
  seriesId: string | null | undefined;
  seriesDay: number | null | undefined;
  className?: string;
}) {
  const { data: series } = useSeriesById(seriesId ?? null);
  if (!seriesId || !series) return null;

  const day = seriesDay ?? series.current_day;
  const total = series.total_days;
  const pct = Math.min(100, Math.round((day / total) * 100));

  return (
    <div
      className={cn(
        "flex w-full items-center gap-2 rounded-md border px-2 py-1.5",
        className,
      )}
      style={{
        borderColor: `${series.color}55`,
        background: `${series.color}10`,
      }}
    >
      <span
        className="grid size-7 shrink-0 place-items-center rounded-md text-sm"
        style={{ background: series.color, color: "white" }}
        aria-hidden
      >
        {series.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider" style={{ color: series.color }}>
            {series.name}
          </p>
          <p className="shrink-0 text-[11px] font-bold tabular-nums" style={{ color: series.color }}>
            DIA {day}/{total}
          </p>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{ width: `${pct}%`, background: series.color }}
          />
        </div>
      </div>
    </div>
  );
}
