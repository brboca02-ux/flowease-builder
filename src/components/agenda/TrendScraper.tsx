import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sparkles, Link as LinkIcon, RefreshCw, Save, X, FileText, Wand2, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import {
  useScrapeTrend,
  useRegenerateDraft,
  useGenerateTitleDraft,
  type GenerationInfo,
  type TitleStyle,
} from "@/lib/agenda-api";
import { TrendScraperProgress } from "./TrendScraperProgress";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { TitleDraftModal, type TitleDraftCacheEntry } from "./TitleDraftModal";
import { cn } from "@/lib/utils";

const TEMPLATES: Array<{
  id: NonNullable<GenerationInfo["template_escolhido"]>;
  label: string;
  emoji: string;
  desc: string;
}> = [
  { id: "educar", label: "Educar", emoji: "💡", desc: "Ensina algo de valor" },
  { id: "inspirar", label: "Inspirar", emoji: "✨", desc: "Motiva à ação" },
  { id: "entreter", label: "Entreter", emoji: "🎬", desc: "Diverte e prende" },
  { id: "convencer", label: "Convencer", emoji: "🎯", desc: "Quebra objeções" },
  { id: "anunciar", label: "Anunciar", emoji: "📣", desc: "Convida à venda" },
];

export function TrendScraper() {
  const [url, setUrl] = useState("");
  const [idioma, setIdioma] = useState("pt-BR");
  const [template, setTemplate] =
    useState<NonNullable<GenerationInfo["template_escolhido"]>>("educar");
  const [force, setForce] = useState(false);

  const { state, start, cancel, reset, updateGeneration } = useScrapeTrend();
  const regen = useRegenerateDraft();
  const titleDraftMut = useGenerateTitleDraft();

  // Cache local de rascunhos por (titulo + estilo) — chave: `${titulo}::${estilo}`
  const draftCacheRef = useRef<Map<string, TitleDraftCacheEntry>>(new Map());
  const [, forceCacheRender] = useState(0);
  const bumpCache = () => forceCacheRender((n) => n + 1);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTitle, setActiveTitle] = useState<{ texto: string; estilo: TitleStyle } | null>(null);

  // Pré-geração invisível: quando termina a raspagem, dispara em background
  // a geração de rascunho dos 5 títulos sugeridos (1 por vez, sem bloquear UI).
  const preloadedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.stage !== "done" || !state.trendId) return;
    const titulos = state.generation?.titulos_gerados ?? [];
    if (titulos.length === 0) return;
    const sig = `${state.trendId}::${titulos.map((t) => t.texto).join("|")}`;
    if (preloadedKeyRef.current === sig) return;
    preloadedKeyRef.current = sig;

    let cancelled = false;
    const sleep = (ms: number) =>
      new Promise<void>((res) => setTimeout(res, ms));
    (async () => {
      // Atraso inicial: dá tempo do usuário ler o resultado antes de gastar IA
      await sleep(1500);
      let backoff = 2500; // espaçamento entre chamadas (evita 429 do gateway)
      for (const t of titulos) {
        if (cancelled) return;
        const estilo = t.estilo as TitleStyle;
        const key = `${t.texto}::${estilo}`;
        if (draftCacheRef.current.has(key)) continue;
        try {
          const r = await titleDraftMut.mutateAsync({
            trend_id: state.trendId!,
            titulo: t.texto,
            estilo,
            template: state.generation?.template_escolhido,
            idioma,
          });
          if (cancelled) return;
          draftCacheRef.current.set(key, { draft: r.draft, loadedAt: Date.now() });
          bumpCache();
        } catch (err) {
          const msg = (err as Error)?.message ?? "";
          // Em rate-limit, aborta a pré-geração silenciosamente:
          // o usuário ainda pode abrir o modal e gerar sob demanda.
          if (/429|rate.?limit|muitas requisi/i.test(msg)) {
            return;
          }
          // outros erros: segue para o próximo
        }
        if (cancelled) return;
        await sleep(backoff);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.stage, state.trendId, state.generation?.titulos_gerados]);

  const isRunning =
    state.stage !== "idle" && state.stage !== "done" && state.stage !== "error";

  function handleStart() {
    if (!url.trim()) {
      toast.error("Cole uma URL para começar");
      return;
    }
    try {
      new URL(url);
    } catch {
      toast.error("URL inválida");
      return;
    }
    void start({ url: url.trim(), template, idioma, force });
  }

  async function handleRegenerate(newTemplate: NonNullable<GenerationInfo["template_escolhido"]>) {
    if (!state.trendId) return;
    setTemplate(newTemplate);
    try {
      const r = await regen.mutateAsync({
        trend_id: state.trendId,
        template: newTemplate,
        idioma,
      });
      updateGeneration(r.generation);
      toast.success(`Rascunho regerado com template "${newTemplate}"`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function handleCopy() {
    const text = state.generation?.rascunho_post ?? "";
    if (!text) return;
    void navigator.clipboard.writeText(text);
    toast.success("Rascunho copiado!");
  }

  return (
    <div className="space-y-4">
      {/* CARD 1 — Configuração */}
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <LinkIcon className="size-4 text-primary" />
          <h3 className="text-sm font-semibold">Configuração da raspagem</h3>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_140px_140px_auto]">
          <div className="space-y-1">
            <Label htmlFor="trend-url" className="text-xs">URL da página</Label>
            <Input
              id="trend-url"
              type="url"
              placeholder="https://exemplo.com/noticia"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={isRunning}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Idioma</Label>
            <Select value={idioma} onValueChange={setIdioma} disabled={isRunning}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pt-BR">Português</SelectItem>
                <SelectItem value="en-US">Inglês</SelectItem>
                <SelectItem value="es-ES">Espanhol</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Template inicial</Label>
            <Select
              value={template}
              onValueChange={(v) => setTemplate(v as typeof template)}
              disabled={isRunning}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TEMPLATES.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.emoji} {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end">
            {isRunning ? (
              <Button onClick={cancel} variant="outline" className="gap-1.5">
                <X className="size-4" /> Cancelar
              </Button>
            ) : (
              <Button onClick={handleStart} className="gap-1.5">
                <Sparkles className="size-4" /> Raspar agora
              </Button>
            )}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            disabled={isRunning}
            className="size-3.5 rounded border-input"
          />
          Ignorar cache (forçar nova extração)
        </label>
      </Card>

      {/* CARD 2 — Captura em andamento / resultado */}
      {(isRunning || state.stage === "done" || state.stage === "error") && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Captura</h3>
            {state.stage === "done" && (
              <ConfidenceBadge
                score={state.confianca}
                source={state.fromCache ? "cache" : state.fonteExtracao}
              />
            )}
          </div>

          <TrendScraperProgress stage={state.stage} />

          {state.stage === "error" && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
              <p className="font-semibold">Falha na raspagem</p>
              <p className="text-xs">{state.error}</p>
              <Button
                onClick={reset}
                size="sm"
                variant="outline"
                className="mt-2 gap-1"
              >
                <RefreshCw className="size-3.5" /> Tentar de novo
              </Button>
            </div>
          )}

          {state.extracted && state.stage !== "error" && (
            <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <div>
                <span className="text-xs font-semibold uppercase text-muted-foreground">Título</span>
                <p className="font-medium">{state.extracted.titulo ?? "—"}</p>
              </div>
              {state.extracted.resumo && (
                <div>
                  <span className="text-xs font-semibold uppercase text-muted-foreground">Resumo</span>
                  <p className="text-muted-foreground">{state.extracted.resumo}</p>
                </div>
              )}
              {state.analysis?.angulo && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {state.analysis.angulo}
                  </span>
                  {state.analysis.nivel_viral && (
                    <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                      viral: {state.analysis.nivel_viral}
                    </span>
                  )}
                  {state.analysis.emocao_predominante && (
                    <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                      {state.analysis.emocao_predominante}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* CARD 3 — Templates (regenerar) */}
      {state.stage === "done" && state.trendId && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Wand2 className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">Trocar template</h3>
            <span className="ml-auto text-xs text-muted-foreground">
              regenera o rascunho sem nova raspagem
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {TEMPLATES.map((t) => {
              const active = state.generation?.template_escolhido === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={regen.isPending}
                  onClick={() => handleRegenerate(t.id)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-lg border p-2.5 text-left transition-colors",
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-input hover:bg-muted",
                    regen.isPending && "opacity-50",
                  )}
                >
                  <span className="text-base">{t.emoji}</span>
                  <span className="text-sm font-semibold">{t.label}</span>
                  <span className="text-[10px] text-muted-foreground">{t.desc}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* CARD 4 — Rascunho final */}
      {state.stage === "done" && state.generation?.rascunho_post && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">Rascunho gerado</h3>
            <span className="ml-auto text-xs text-muted-foreground">
              template: {state.generation.template_escolhido}
            </span>
          </div>

          {state.generation.titulos_gerados && state.generation.titulos_gerados.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Títulos sugeridos</Label>
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                  <MousePointerClick className="size-3" /> clique para explorar
                </span>
              </div>
              <div className="space-y-1">
                {state.generation.titulos_gerados.map((t, i) => {
                  const estilo = t.estilo as TitleStyle;
                  const cached = draftCacheRef.current.has(`${t.texto}::${estilo}`);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setActiveTitle({ texto: t.texto, estilo });
                        setModalOpen(true);
                      }}
                      className="group flex w-full items-start gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-left text-sm transition-colors hover:border-primary/60 hover:bg-primary/5"
                    >
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                        {t.estilo}
                      </span>
                      <span className="flex-1">{t.texto}</span>
                      {cached && (
                        <span
                          title="Rascunho pré-gerado"
                          className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                        >
                          ⚡ pronto
                        </span>
                      )}
                      <Sparkles className="size-3.5 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="draft-text" className="text-xs">Post (editável)</Label>
            <Textarea
              id="draft-text"
              value={state.generation.rascunho_post ?? ""}
              onChange={(e) => updateGeneration({ rascunho_post: e.target.value })}
              rows={10}
              className="font-mono text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={handleCopy} variant="outline" size="sm" className="gap-1.5">
              <Save className="size-3.5" /> Copiar texto
            </Button>
            <Button onClick={reset} variant="ghost" size="sm" className="gap-1.5">
              <RefreshCw className="size-3.5" /> Nova raspagem
            </Button>
          </div>
        </Card>
      )}

      {/* MODAL — explorar título */}
      <TitleDraftModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        trendId={state.trendId}
        titulo={activeTitle?.texto ?? ""}
        estilo={activeTitle?.estilo ?? "viral"}
        template={state.generation?.template_escolhido}
        idioma={idioma}
        cache={draftCacheRef.current}
        onCacheUpdate={bumpCache}
        onSaveDraft={(d) => {
          updateGeneration({ rascunho_post: d.post_completo });
        }}
      />
    </div>
  );
}
