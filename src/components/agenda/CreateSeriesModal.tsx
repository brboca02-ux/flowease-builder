import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useCreateSeries, SERIES_EMOJIS } from "@/lib/agenda-api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Layers, Sparkles } from "lucide-react";

const COLOR_PRESETS = [
  "#C9A227", // gold DSV
  "#0A1F44", // navy DSV
  "#EF4444", // red
  "#10B981", // green
  "#3B82F6", // blue
  "#8B5CF6", // purple
  "#F59E0B", // amber
  "#EC4899", // pink
];

const SUGGESTED = [
  { emoji: "🔥", name: "30 Dias, 30 Benefícios do Nome Limpo", days: 30 },
  { emoji: "💎", name: "7 Dias para Sair do Vermelho", days: 7 },
  { emoji: "💰", name: "21 Dias de Educação Financeira", days: 21 },
];

export function CreateSeriesModal({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: (id: string) => void;
}) {
  const create = useCreateSeries();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [days, setDays] = useState<number>(30);
  const [emoji, setEmoji] = useState<string>("🔥");
  const [color, setColor] = useState<string>("#C9A227");

  function reset() {
    setName("");
    setDescription("");
    setDays(30);
    setEmoji("🔥");
    setColor("#C9A227");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Dê um nome à série");
      return;
    }
    if (days < 1 || days > 365) {
      toast.error("Total de dias deve estar entre 1 e 365");
      return;
    }
    try {
      const s = await create.mutateAsync({
        name: name.trim(),
        description: description.trim(),
        total_days: days,
        emoji,
        color,
      });
      toast.success(`Série criada: ${emoji} ${s.name}`, {
        description: `${days} dias planejados — vincule posts para começar.`,
      });
      reset();
      onOpenChange(false);
      onCreated?.(s.id);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  function applySuggestion(s: (typeof SUGGESTED)[number]) {
    setName(s.name);
    setDays(s.days);
    setEmoji(s.emoji);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-5" style={{ color }} />
            Nova série sequencial
          </DialogTitle>
          <DialogDescription>
            Agrupe posts numerados ("DIA 1/30", "DIA 2/30"…). O contador avança automaticamente
            quando cada post da série é publicado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-4">
          {/* Sugestões DSV */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs">
              <Sparkles className="size-3.5 text-[#C9A227]" /> Sugestões DSV
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => applySuggestion(s)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/30 px-2.5 py-1 text-[11px] font-medium hover:border-[#C9A227] hover:bg-[#C9A227]/10"
                >
                  <span>{s.emoji}</span>
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="series-name">Nome da série</Label>
            <Input
              id="series-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='Ex.: "30 Dias, 30 Benefícios do Nome Limpo"'
              maxLength={120}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="series-days">Total de dias</Label>
              <Input
                id="series-days"
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Emoji</Label>
              <div className="flex flex-wrap gap-1">
                {SERIES_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={cn(
                      "grid size-8 place-items-center rounded-md border text-lg transition-all",
                      emoji === em
                        ? "border-foreground bg-accent shadow-sm"
                        : "border-border hover:border-foreground/40",
                    )}
                    aria-label={`Escolher emoji ${em}`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cor da série</Label>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "size-8 rounded-md border-2 transition-all",
                    color === c ? "scale-110 border-foreground shadow-md" : "border-transparent hover:scale-105",
                  )}
                  style={{ background: c }}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="series-desc">Descrição (opcional)</Label>
            <Textarea
              id="series-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tema, tom, hook recorrente, regra de ouro…"
              rows={3}
              maxLength={500}
            />
          </div>

          {/* Preview */}
          <div
            className="rounded-md border px-3 py-2"
            style={{ borderColor: `${color}55`, background: `${color}10` }}
          >
            <div className="flex items-center gap-2">
              <span
                className="grid size-8 place-items-center rounded-md text-base text-white"
                style={{ background: color }}
              >
                {emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold uppercase tracking-wider" style={{ color }}>
                  {name || "Nome da série"}
                </p>
                <p className="text-[10px] font-bold tabular-nums text-muted-foreground">
                  DIA 0/{days} — começará no próximo post vinculado
                </p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={create.isPending} style={{ background: color }}>
              {create.isPending ? "Criando…" : "Criar série"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
