import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Layers, Plus, X, Loader2 } from "lucide-react";
import { useSeries, useAssignPostToSeries } from "@/lib/agenda-api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * Botão "Série" em cada ApprovalCard.
 * - Vincula o post a uma série existente (escolhe o dia ou usa current_day+1)
 * - Permite desvincular
 * - Atalho para abrir o modal de criação
 */
export function SeriesMarkerButton({
  postId,
  currentSeriesId,
  currentSeriesDay,
  onCreateNew,
}: {
  postId: string;
  currentSeriesId: string | null;
  currentSeriesDay: number | null;
  onCreateNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [dayOverride, setDayOverride] = useState<string>("");
  const { data: seriesList = [], isLoading } = useSeries({ activeOnly: true });
  const assign = useAssignPostToSeries();

  const linked = !!currentSeriesId;
  const linkedSeries = linked ? seriesList.find((s) => s.id === currentSeriesId) : null;

  async function link(seriesId: string) {
    try {
      const day = dayOverride.trim() ? Number(dayOverride) : null;
      await assign.mutateAsync({
        post_id: postId,
        series_id: seriesId,
        series_day: day,
      });
      toast.success("Post vinculado à série");
      setOpen(false);
      setDayOverride("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function unlink() {
    try {
      await assign.mutateAsync({ post_id: postId, series_id: null });
      toast.success("Vínculo removido");
      setOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant={linked ? "default" : "outline"}
          className={cn(linked && "bg-[#C9A227] text-[#0A1F44] hover:bg-[#C9A227]/90")}
          disabled={assign.isPending}
        >
          {assign.isPending ? (
            <Loader2 className="mr-1 size-3.5 animate-spin" />
          ) : (
            <Layers className="mr-1 size-3.5" />
          )}
          {linked && linkedSeries
            ? `${linkedSeries.emoji} DIA ${currentSeriesDay ?? "?"}/${linkedSeries.total_days}`
            : "Série"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3" align="start">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {linked ? "Mudar série" : "Vincular a uma série"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            O contador avança automaticamente após publicar.
          </p>
        </div>

        {linked && linkedSeries && (
          <div
            className="flex items-center justify-between rounded-md border px-2 py-1.5"
            style={{ borderColor: `${linkedSeries.color}55`, background: `${linkedSeries.color}10` }}
          >
            <span className="flex items-center gap-1.5 text-xs font-medium">
              <span>{linkedSeries.emoji}</span>
              <span className="truncate">{linkedSeries.name}</span>
              <span className="text-[10px] tabular-nums opacity-70">
                · DIA {currentSeriesDay ?? "?"}/{linkedSeries.total_days}
              </span>
            </span>
            <button
              type="button"
              onClick={unlink}
              className="rounded p-1 hover:bg-background"
              aria-label="Remover vínculo"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor={`day-${postId}`} className="text-[11px]">
            Dia (opcional — em branco usa próximo dia)
          </Label>
          <Input
            id={`day-${postId}`}
            type="number"
            min={1}
            placeholder="Auto"
            value={dayOverride}
            onChange={(e) => setDayOverride(e.target.value)}
            className="h-8 text-xs"
          />
        </div>

        <div className="max-h-56 space-y-1 overflow-y-auto border-t border-border pt-2">
          {isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
          {!isLoading && seriesList.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Nenhuma série ativa. Crie a primeira abaixo.
            </p>
          )}
          {seriesList.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => link(s.id)}
              disabled={assign.isPending}
              className={cn(
                "flex w-full items-center gap-2 rounded-md border border-border px-2 py-1.5 text-left text-xs transition-colors hover:border-foreground/40",
                s.id === currentSeriesId && "ring-1 ring-foreground/30",
              )}
            >
              <span
                className="grid size-6 place-items-center rounded text-sm text-white"
                style={{ background: s.color }}
              >
                {s.emoji}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              <span className="shrink-0 text-[10px] font-bold tabular-nums text-muted-foreground">
                {s.current_day}/{s.total_days}
              </span>
            </button>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full border-dashed"
          onClick={() => {
            setOpen(false);
            onCreateNew();
          }}
        >
          <Plus className="mr-1 size-3.5" />
          Criar nova série
        </Button>
      </PopoverContent>
    </Popover>
  );
}
