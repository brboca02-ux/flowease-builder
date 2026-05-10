import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Bot, Loader2, AlertTriangle, CheckCircle2, X, Plus, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import {
  useAutoPilotConfig,
  useUpdateAutoPilotConfig,
  useAutopilotRuns,
  useGenerateNow,
  useNextWeekConflicts,
  type ContentCategory,
} from "@/lib/agenda-api";
import { ContentMixSlider, type MixValues } from "./ContentMixSlider";
import { cn } from "@/lib/utils";

const DAYS = [
  { v: 1, l: "Seg" },
  { v: 2, l: "Ter" },
  { v: 3, l: "Qua" },
  { v: 4, l: "Qui" },
  { v: 5, l: "Sex" },
  { v: 6, l: "Sab" },
  { v: 0, l: "Dom" },
];

export function AutoPilotConfig() {
  const { data: cfg } = useAutoPilotConfig();
  const update = useUpdateAutoPilotConfig();
  const generate = useGenerateNow();
  const { data: runs = [] } = useAutopilotRuns(5);
  const { data: conflicts = [] } = useNextWeekConflicts();

  const [enabled, setEnabled] = useState(false);
  const [genDay, setGenDay] = useState(0);
  const [genHour, setGenHour] = useState(20);
  const [postsPerDay, setPostsPerDay] = useState(3);
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [postingTimes, setPostingTimes] = useState<string[]>(["08:00", "12:00", "18:00"]);
  const [mix, setMix] = useState<MixValues>({ educational: 40, engagement: 30, inspirational: 20, sales: 10 });
  const [locked, setLocked] = useState<ContentCategory[]>([]);
  const [theme, setTheme] = useState("");
  const [requireApproval, setRequireApproval] = useState(true);

  useEffect(() => {
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setGenDay(cfg.generation_day);
    setGenHour(cfg.generation_hour);
    setPostsPerDay(cfg.posts_per_day);
    setActiveDays(cfg.active_days);
    setPostingTimes(cfg.posting_times.map((t) => t.slice(0, 5)));
    setMix({
      educational: cfg.mix_educational,
      engagement: cfg.mix_engagement,
      inspirational: cfg.mix_inspirational,
      sales: cfg.mix_sales,
    });
    setLocked((cfg.locked_categories ?? []) as ContentCategory[]);
    setTheme(cfg.theme_anchor ?? "");
    setRequireApproval(cfg.require_approval);
  }, [cfg]);

  const total = mix.educational + mix.engagement + mix.inspirational + mix.sales;
  const slotsCount = activeDays.length * postsPerDay;
  const timesValid = postingTimes.length === postsPerDay;

  async function save() {
    if (total !== 100) return toast.error("Mix deve somar 100%");
    if (!timesValid) return toast.error(`Você precisa de ${postsPerDay} horários (tem ${postingTimes.length})`);
    try {
      await update.mutateAsync({
        enabled,
        generation_day: genDay,
        generation_hour: genHour,
        posts_per_day: postsPerDay,
        active_days: activeDays,
        posting_times: postingTimes.map((t) => `${t}:00`),
        mix_educational: mix.educational,
        mix_engagement: mix.engagement,
        mix_inspirational: mix.inspirational,
        mix_sales: mix.sales,
        locked_categories: locked,
        theme_anchor: theme || null,
        require_approval: requireApproval,
      });
      toast.success("Piloto automático salvo");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function generateNow() {
    try {
      const r = await generate.mutateAsync();
      if (r.generation_mode === "local_fallback") {
        toast.warning(`${r.warning ?? "Geração básica concluída sem IA."} — ${r.posts_generated} posts criados`);
        return;
      }
      toast.success(`Geração concluída — ${r.posts_generated} posts criados`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function toggleDay(d: number) {
    setActiveDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }
  function setTime(i: number, v: string) {
    setPostingTimes((prev) => prev.map((t, idx) => (idx === i ? v : t)));
  }
  function addTime() {
    if (postingTimes.length >= 6) return;
    setPostingTimes((prev) => [...prev, "12:00"]);
  }
  function removeTime(i: number) {
    setPostingTimes((prev) => prev.filter((_, idx) => idx !== i));
  }

  const lastRun = runs[0];

  return (
    <Card className="space-y-5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
           <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">
             <Bot className="size-4" /> Piloto Automático
           </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            A IA cria posts da semana toda baseado nas suas regras.
          </p>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </div>

      {/* Last run status */}
      {lastRun && (
        <div className={cn("flex items-center gap-2 rounded-md p-2 text-xs",
          lastRun.status === "success" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" :
          lastRun.status === "failed" ? "bg-destructive/10 text-destructive" :
          "bg-muted text-muted-foreground"
        )}>
          {lastRun.status === "success" ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
          <span>
            Última execução: {new Date(lastRun.created_at).toLocaleString("pt-BR")} — {lastRun.status === "success" ? `${lastRun.posts_generated} posts` : lastRun.status === "failed" ? `falhou (${lastRun.error_message?.slice(0, 80)})` : lastRun.status}
          </span>
        </div>
      )}

      {/* Generation schedule */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="autopilot-gen-day" className="text-xs">Quando gerar</Label>
          <select id="autopilot-gen-day" aria-label="Dia da semana para gerar" value={genDay} onChange={(e) => setGenDay(parseInt(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
            {DAYS.map((d) => <option key={d.v} value={d.v}>{d.l}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="autopilot-gen-hour" className="text-xs">Hora</Label>
          <select id="autopilot-gen-hour" aria-label="Hora para gerar" value={genHour} onChange={(e) => setGenHour(parseInt(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
        </div>
      </div>

      {/* Active days */}
      <div className="space-y-1.5">
        <Label className="text-xs" id="autopilot-days-label">Dias para publicar</Label>
        <div className="flex flex-wrap gap-1" role="group" aria-labelledby="autopilot-days-label">
          {DAYS.map((d) => {
            const active = activeDays.includes(d.v);
            return (
              <button
                key={d.v}
                type="button"
                onClick={() => toggleDay(d.v)}
                aria-pressed={active}
                aria-label={`${active ? "Remover" : "Adicionar"} ${d.l} dos dias de publicação`}
                className={cn("rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80")}>
                {d.l}
              </button>
            );
          })}
        </div>
      </div>

      {/* Posts per day */}
      <div className="space-y-1.5">
        <Label className="text-xs">Posts por dia</Label>
        <div className="flex items-center gap-2">
          <Input type="number" min={1} max={6} value={postsPerDay} onChange={(e) => setPostsPerDay(Math.max(1, Math.min(6, parseInt(e.target.value) || 1)))} className="h-9 w-20" />
          <span className="text-xs text-muted-foreground">×</span>
          <span className="text-xs text-muted-foreground">{activeDays.length} dias = <strong className="text-foreground">{slotsCount} posts/semana</strong></span>
        </div>
      </div>

      {/* Posting times */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs" id="autopilot-times-label">Horários de publicação</Label>
          <Button type="button" size="sm" variant="ghost" onClick={addTime} disabled={postingTimes.length >= 6}>
            <Plus className="size-3" aria-hidden="true" /> Adicionar
          </Button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="autopilot-times-label">
          {postingTimes.map((t, i) => (
            <div key={i} className="flex items-center gap-1 rounded-md border border-border px-2 py-1">
              <Input
                type="time"
                value={t}
                onChange={(e) => setTime(i, e.target.value)}
                aria-label={`Horário de publicação ${i + 1}`}
                className="h-7 w-24 border-0 p-0"
              />
              <button
                type="button"
                onClick={() => removeTime(i)}
                aria-label={`Remover horário ${t}`}
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        {!timesValid && (
          <p className="text-xs text-destructive">⚠️ Adicione {postsPerDay - postingTimes.length > 0 ? `mais ${postsPerDay - postingTimes.length}` : "menos"} horário(s) para bater com posts/dia.</p>
        )}
      </div>

      {/* Mix sliders */}
      <div className="space-y-1.5">
        <Label className="text-xs">Mix de conteúdo</Label>
        <ContentMixSlider values={mix} locked={locked} onChange={(v, l) => { setMix(v); setLocked(l); }} />
      </div>

      {/* Theme anchor */}
      <div className="space-y-1.5">
        <Label htmlFor="theme" className="text-xs">Tema fio condutor (opcional)</Label>
         <Textarea id="theme" rows={2} value={theme} onChange={(e) => setTheme(e.target.value)}
           placeholder="Ex.: Campanha de Lançamento — foco em autoridade e provas sociais" />
      </div>

      {/* Require approval */}
      <div className="flex items-center justify-between rounded-md border border-border p-3">
        <div>
          <Label className="text-sm font-medium">Exigir aprovação manual</Label>
          <p className="text-xs text-muted-foreground">Posts gerados ficam na fila até você aprovar.</p>
        </div>
        <Switch checked={requireApproval} onCheckedChange={setRequireApproval} />
      </div>

      {/* Conflicts */}
      {conflicts.length > 0 && (
        <div
          className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300"
          role="region"
          aria-labelledby="autopilot-conflicts-heading"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p id="autopilot-conflicts-heading" className="font-medium">
                {conflicts.length} post{conflicts.length > 1 ? "s manuais já agendados" : " manual já agendado"} na próxima semana
              </p>
              <p className="text-amber-700/80 dark:text-amber-300/70">
                O Piloto <strong>pulará estes slots</strong>. Reorganize ou remova antes de gerar para evitar lacunas.
              </p>
            </div>
          </div>
          <ul className="mt-1 space-y-1 border-t border-amber-500/20 pt-2">
            {conflicts.slice(0, 6).map((c) => {
              const when = c.scheduled_at
                ? format(new Date(c.scheduled_at), "EEE dd/MM HH:mm", { locale: ptBR })
                : "sem data";
              return (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="font-mono text-[10px] opacity-70 mr-2">{when}</span>
                    {c.title?.trim() || "Post sem título"}
                  </span>
                  <Link
                    to="/agenda"
                    aria-label={`Abrir post "${c.title?.trim() || "sem título"}" em ${when}`}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-900 underline-offset-2 hover:underline dark:text-amber-100"
                  >
                    Abrir
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
            {conflicts.length > 6 && (
              <li className="text-[11px] opacity-70">
                + {conflicts.length - 6} outros posts em conflito.
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="flex gap-2">
        <Button onClick={save} disabled={update.isPending || total !== 100} className="flex-1">
          {update.isPending ? "Salvando..." : "Salvar configuração"}
        </Button>
        <Button onClick={generateNow} disabled={generate.isPending} variant="outline">
          {generate.isPending ? <><Loader2 className="mr-2 size-4 animate-spin" /> Orquestrando...</> : "Gerar agora"}
        </Button>
      </div>
    </Card>
  );
}
