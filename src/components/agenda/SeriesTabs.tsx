import { useSeries, type PostSeries } from "@/lib/agenda-api";
import { cn } from "@/lib/utils";
import { Plus, Layers } from "lucide-react";

export type SeriesFilter = string | "all" | "none";

/**
 * Tabs de Séries (N1.5) — abaixo do FormatTabs.
 * - "Todos": mostra todos os posts
 * - "Sem série": só posts sem series_id
 * - cada série ativa: filtra pelo seu id
 * Botão "+ Nova série" abre o modal de criação.
 */
export function SeriesTabs({
  activeSeries,
  postsCounts,
  onSeriesChange,
  onCreateClick,
  className,
}: {
  activeSeries: SeriesFilter;
  /** Mapa de seriesId → quantidade de posts (use "none" para órfãos, "all" para total). */
  postsCounts: Record<string, number>;
  onSeriesChange: (filter: SeriesFilter) => void;
  onCreateClick: () => void;
  className?: string;
}) {
  const { data: seriesList = [], isLoading } = useSeries({ activeOnly: true });

  return (
    <div className={cn("w-full", className)}>
      <div className="flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
        <SeriesChip
          active={activeSeries === "all"}
          onClick={() => onSeriesChange("all")}
          icon={<Layers className="size-3.5" />}
          label="Todos"
          count={postsCounts.all ?? 0}
        />
        <SeriesChip
          active={activeSeries === "none"}
          onClick={() => onSeriesChange("none")}
          icon={<span className="text-xs">∅</span>}
          label="Sem série"
          count={postsCounts.none ?? 0}
          muted
        />
        {seriesList.map((s) => (
          <SeriesChip
            key={s.id}
            active={activeSeries === s.id}
            onClick={() => onSeriesChange(s.id)}
            icon={<span className="text-sm leading-none">{s.emoji}</span>}
            label={s.name}
            count={postsCounts[s.id] ?? 0}
            color={s.color}
            subtitle={`DIA ${s.current_day}/${s.total_days}`}
          />
        ))}
        {isLoading && (
          <span className="shrink-0 text-[10px] text-muted-foreground">Carregando séries…</span>
        )}
        <button
          type="button"
          onClick={onCreateClick}
          className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-all hover:scale-[1.03] hover:border-foreground/40 hover:text-foreground"
        >
          <Plus className="size-3.5" />
          Nova série
        </button>
      </div>
    </div>
  );
}

function SeriesChip({
  active,
  onClick,
  icon,
  label,
  count,
  color,
  subtitle,
  muted,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
  color?: string;
  subtitle?: string;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 hover:scale-[1.03]",
        active
          ? "border-transparent text-white shadow-md"
          : muted
            ? "border-dashed border-border bg-background text-muted-foreground hover:border-foreground/40"
            : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground",
      )}
      style={active ? { background: color ?? "hsl(var(--primary))" } : undefined}
    >
      <span className="grid size-4 place-items-center">{icon}</span>
      <span className="max-w-[140px] truncate">{label}</span>
      {subtitle && (
        <span className={cn("text-[9px] font-bold uppercase tracking-wider opacity-80", active ? "text-white/90" : "")}>
          {subtitle}
        </span>
      )}
      <span
        className={cn(
          "ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold",
          active ? "bg-white/25 text-white" : "bg-muted text-foreground/70",
        )}
      >
        {count}
      </span>
    </button>
  );
}

export type { PostSeries };
