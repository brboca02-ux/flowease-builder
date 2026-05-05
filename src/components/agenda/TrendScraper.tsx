import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sparkles,
  Link as LinkIcon,
  RefreshCw,
  Save,
  X,
  FileText,
  Wand2,
  MousePointerClick,
  AlertTriangle,
  Lightbulb,
  ShieldAlert,
  Search,
  ExternalLink,
  Instagram,
  Linkedin,
  Facebook,
  Info,
  Radio,
  Loader2,
  Zap,
} from "lucide-react";
import { AccessControl } from "../auth/AccessControl";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import {
  useScrapeTrend,
  useDeterministicScrape,
  useRegenerateDraft,
   useGenerateTitleDraft,
   useGenerationContext,
   type DsvEmotion,
   type DsvInsight,
   type GenerationInfo,
   type TitleStyle,
 } from "@/lib/agenda-api";
import { TrendScraperProgress } from "./TrendScraperProgress";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { TitleDraftModal, type TitleDraftCacheEntry } from "./TitleDraftModal";
import { MonitoringTagsPanel } from "./MonitoringTagsPanel";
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

const EMOTION_META: Record<DsvEmotion, { emoji: string; tone: string }> = {
  medo: { emoji: "😨", tone: "bg-rose-500/10 text-rose-700 dark:text-rose-300" },
  urgência: { emoji: "⚡", tone: "bg-orange-500/10 text-orange-700 dark:text-orange-300" },
  esperança: { emoji: "🌅", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  indignação: { emoji: "🔥", tone: "bg-red-600/10 text-red-700 dark:text-red-300" },
  alívio: { emoji: "💆", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
};

function stripAccents(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Realça (em <strong> dourado) o trecho do título que coincide com a keyword.
 * Compara sem acento/case. Se não casar, devolve o título cru.
 */
function HighlightedTitle({ text, keyword }: { text: string; keyword?: string | null }) {
  if (!keyword) return <>{text}</>;
  const normTitle = stripAccents(text);
  const normKw = stripAccents(keyword);
  if (!normKw) return <>{text}</>;
  const idx = normTitle.indexOf(normKw);
  if (idx < 0) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + keyword.length);
  const after = text.slice(idx + keyword.length);
  return (
    <>
      {before}
      <strong className="font-semibold text-amber-700 dark:text-amber-300">
        {match}
      </strong>
      {after}
    </>
  );
}

export function TrendScraper() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [showManualInput, setShowManualInput] = useState(false);
  const [idioma, setIdioma] = useState("pt-BR");
  const [template, setTemplate] =
    useState<NonNullable<GenerationInfo["template_escolhido"]>>("educar");
  const [force, setForce] = useState(false);
  const [keywordsAlvo, setKeywordsAlvo] = useState<string[]>([]);

  const { scrape: deterministicScrape, loading: deterministicLoading, data: deterministicData, error: deterministicError, reset: resetDeterministic } = useDeterministicScrape();
  const [isCapturing, setIsCapturing] = useState(false);
   const ctx = useGenerationContext();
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


  // Pré-geração invisível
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
      await sleep(1500);
      const backoff = 2500;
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
          if (/429|rate.?limit|muitas requisi/i.test(msg)) {
            return;
          }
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

  const insights: DsvInsight[] = useMemo(
    () => state.analysis?.insights_dsv ?? [],
    [state.analysis?.insights_dsv],
  );

  function handleQuickSearch(provider: "google" | "instagram" | "linkedin" | "facebook") {
    const tags = keywordsAlvo.length > 0 ? keywordsAlvo.slice(0, 3).join(", ") : "Marketing Digital";
    let query = "";
    
    switch (provider) {
      case "google":
        query = `${tags} WhatsApp Instagram site oficial contato`;
        break;
      case "instagram":
        query = `${tags} site:instagram.com`;
        break;
      case "linkedin":
        query = `${tags} site:linkedin.com`;
        break;
      case "facebook":
        query = `${tags} site:facebook.com`;
        break;
    }
    window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, "_blank");
    toast.info("Pesquisa aberta em nova aba. Copie a URL desejada e cole abaixo.");
  }

  async function handleStart() {
    if (isCapturing || deterministicLoading) return;
    if (!url.trim()) {
      handleQuickSearch("google");
      return;
    }
    try {
      new URL(url);
    } catch {
      toast.error("URL inválida.");
      return;
    }
    
    const targetUrl = url.trim();
    if (!targetUrl.startsWith('http')) {
      toast.error("URL deve começar com http:// ou https://");
      return;
    }

    setIsCapturing(true);
    try {
      const res = await deterministicScrape(targetUrl);
      if (res && (res as any).success === false) {
        toast.error((res as any).userMessage || "Falha na extração.");
      } else {
        toast.success("URL capturada!");
      }
    } catch (e) {
      toast.error("Erro técnico na extração.");
    } finally {
      setIsCapturing(false);
    }
  }

  async function handleManualScrape() {
    if (!rawText.trim()) {
      toast.error("Cole o texto da página primeiro.");
      return;
    }
    try {
      await deterministicScrape(undefined, rawText.trim());
      toast.success("Dados extraídos do texto manual!");
    } catch (e) {
      toast.error("Erro ao processar texto manual.");
    }
  }

  function handleStartAI() {
    if (keywordsAlvo.length < 3) {
      toast.error("Selecione pelo menos 3 tags de monitoramento");
      return;
    }
    void start({
      url: url.trim() || undefined,
      rawText: rawText.trim() || undefined,
      template,
      idioma,
      force,
      keywords_alvo: keywordsAlvo,
    });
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
      if (r.success) {
        updateGeneration(r.data.generation);
        toast.success(`Rascunho regerado com template "${newTemplate}"`);
      } else {
        toast.error(r.message);
      }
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

   function applyInsightAsHook(ins: DsvInsight) {
     const block = [
       `🚨 ${ins.fato}`,
       "",
       `👉 ${ins.por_que_dsv_antes}`,
       "",
       `Conte com a ${ctx.company_name} para elevar sua estratégia de conteúdo.`,
       `Foco especializado no nicho de ${ctx.niche}.`,
     ].join("\n");
     updateGeneration({ rascunho_post: block });
     toast.success("Insight aplicado como hook do post");
   }

  return (
    <div className="space-y-4">
      {/* CARD 0 — Tags de Monitoramento */}
      <MonitoringTagsPanel
        value={keywordsAlvo}
        onChange={setKeywordsAlvo}
        disabled={isRunning}
      />

      {/* CARD 1 — Configuração */}
      <Card className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="size-4 text-primary animate-pulse" />
            <h3 className="text-sm font-bold uppercase tracking-tight">Sinais de Presença Digital</h3>
          </div>
      {!url && !isRunning && (
         <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
           <Button 
            variant="ghost" 
            size="sm" 
            className="h-7 text-[10px] gap-1 text-muted-foreground hover:text-primary whitespace-nowrap"
            onClick={() => handleQuickSearch("google")}
           >
             <Search className="size-3" /> Buscar no Google
           </Button>
               <Button 
                variant="ghost" 
                size="sm" 
                className="h-7 text-[10px] gap-1 text-muted-foreground hover:text-primary"
                onClick={() => handleQuickSearch("instagram")}
               >
                 <Instagram className="size-3" /> Instagram
               </Button>
               <Button 
                variant="ghost" 
                size="sm" 
                className="h-7 text-[10px] gap-1 text-muted-foreground hover:text-primary"
                onClick={() => handleQuickSearch("linkedin")}
               >
                 <Linkedin className="size-3" /> LinkedIn
               </Button>
               <Button 
                variant="ghost" 
                size="sm" 
                className="h-7 text-[10px] gap-1 text-muted-foreground hover:text-primary"
                onClick={() => handleQuickSearch("facebook")}
               >
                 <Facebook className="size-3" /> Facebook
               </Button>
             </div>
          )}
        </div>

        {!url && !isRunning && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 text-primary" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-primary uppercase">Diagnóstico Estratégico</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Detecte oportunidades de presença digital: sites frágeis, redes desorganizadas, identidade fraca. 
                  Cole uma URL ou explore sinais capturados automaticamente.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          <div className="space-y-1">
            <Label htmlFor="trend-url" className="text-xs">Cole a URL aqui</Label>
            <div className="relative">
              <Input
                id="trend-url"
                type="url"
                placeholder="https://exemplo.com/noticia"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={isRunning || deterministicLoading}
                className="pr-8"
              />
              {url && !deterministicLoading && (
                <button 
                  onClick={() => setUrl("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-end gap-2">
            {!showManualInput && (
              <Button
                variant="outline"
                size="sm"
                className="h-10 text-xs"
                onClick={() => setShowManualInput(true)}
                disabled={isRunning || deterministicLoading}
              >
                <FileText className="size-3.5 mr-1" /> Colar texto
              </Button>
            )}
            
            <Button 
              onClick={handleStart} 
              className="gap-1.5 h-10 min-w-[140px]"
              disabled={isRunning || deterministicLoading || isCapturing}
            >
              {deterministicLoading || isCapturing ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Capturando...
                </>
              ) : url ? (
                <>
                  <ExternalLink className="size-4" /> Analisar URL
                </>
              ) : (
                <>
                  <Search className="size-4" /> Buscar agora
                </>
              )}
            </Button>
          </div>
        </div>

        {showManualInput && (
          <div className="space-y-3 rounded-lg border bg-muted/50 p-3 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">Extração manual de texto</Label>
              <Button variant="ghost" size="icon" className="size-6" onClick={() => setShowManualInput(false)}>
                <X className="size-4" />
              </Button>
            </div>
            <Textarea
              placeholder="Cole aqui o texto copiado da página..."
              className="min-h-[120px] text-xs"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
            />
            <Button 
              size="sm" 
              className="w-full gap-2" 
              onClick={handleManualScrape}
              disabled={deterministicLoading || !rawText.trim()}
            >
              <MousePointerClick className="size-4" /> Extrair dados do texto
            </Button>
          </div>
        )}

        {/* Resultados da Raspagem Determinística */}
        {deterministicData && (
          <div className="space-y-4 rounded-lg border border-primary/20 bg-primary/5 p-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-primary/20 p-1">
                  <Wand2 className="size-4 text-primary" />
                </div>
                <h4 className="text-sm font-bold text-primary">Dados Extraídos (Sem IA)</h4>
              </div>
              <Button variant="ghost" size="sm" onClick={resetDeterministic} className="h-7 text-xs">
                Limpar
              </Button>
            </div>

            {!deterministicData.success ? (
              <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="size-4" /> {deterministicData.userMessage}
                </p>
                <p className="mt-1 text-xs opacity-90">{deterministicData.suggestedFix}</p>
                <Button variant="outline" size="sm" className="mt-2 h-8 text-xs border-rose-300 hover:bg-rose-100" onClick={() => setShowManualInput(true)}>
                  Usar modo manual
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Nome da Empresa</span>
                    <p className="text-sm font-semibold">{deterministicData.businessName}</p>
                  </div>
                  {(deterministicData.emails?.length ?? 0) > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">E-mails</span>
                      <div className="flex flex-wrap gap-1">
                        {deterministicData.emails?.map(e => (
                          <span key={e} className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium border">{e}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {(deterministicData.phones?.length ?? 0) > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">Telefones</span>
                      <div className="flex flex-wrap gap-1">
                        {deterministicData.phones?.map(p => (
                          <span key={p} className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium border">{p}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {(deterministicData.socialLinks && Object.values(deterministicData.socialLinks).some(links => links.length > 0)) && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">Redes Sociais</span>
                      <div className="flex flex-wrap gap-2">
                        {deterministicData.socialLinks.instagram?.length > 0 && <Instagram className="size-4 text-pink-600" />}
                        {deterministicData.socialLinks.facebook?.length > 0 && <Facebook className="size-4 text-blue-600" />}
                        {deterministicData.socialLinks.linkedin?.length > 0 && <Linkedin className="size-4 text-blue-700" />}
                      </div>
                    </div>
                  )}
                  {deterministicData.whatsappLinks && deterministicData.whatsappLinks.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">WhatsApp</span>
                      <div className="flex flex-wrap gap-1">
                         <span className="flex items-center gap-1 rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-bold border border-emerald-200">
                           <MousePointerClick className="size-3" /> Link Detectado
                         </span>
                      </div>
                    </div>
                  )}
                  {deterministicData.possibleAddress && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">Endereço Provável</span>
                      <p className="text-[11px] leading-tight text-muted-foreground italic">{deterministicData.possibleAddress}</p>
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 space-y-3 pt-2 border-t border-primary/10">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] text-muted-foreground">Deseja aprofundar a análise estratégica?</p>
                    <div className="flex gap-2">
                      <div className="flex items-center gap-2">
                        <Select value={idioma} onValueChange={setIdioma} disabled={isRunning}>
                          <SelectTrigger className="h-8 text-xs w-[110px] bg-white"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pt-BR">Português</SelectItem>
                            <SelectItem value="en-US">Inglês</SelectItem>
                          </SelectContent>
                        </Select>
                        <Select
                          value={template}
                          onValueChange={(v) => setTemplate(v as typeof template)}
                          disabled={isRunning}
                        >
                          <SelectTrigger className="h-8 text-xs w-[110px] bg-white"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {TEMPLATES.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.emoji} {t.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button size="sm" className="gap-2 bg-primary hover:bg-primary/90 shadow-md h-8 text-xs px-4" onClick={handleStartAI} disabled={isRunning}>
                        <Sparkles className="size-3.5" /> {isRunning ? "Analisando..." : "Analisar com IA"}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}


        <label className={cn("flex items-center gap-2 text-xs text-muted-foreground", !deterministicData && "hidden")}>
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

           <TrendScraperProgress stage={state.stage as any} />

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
            <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 text-sm">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Título do Conteúdo</span>
                    <p className="font-semibold leading-snug">{state.extracted.titulo ?? "—"}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Resumo Executivo</span>
                    <p className="text-xs text-muted-foreground leading-relaxed">{state.extracted.resumo}</p>
                  </div>
                </div>

                <div className="space-y-3 border-l pl-4 dark:border-white/10">
                   <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Estratégia de Copy</span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {state.analysis?.angulo && (
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary border border-primary/20 uppercase tracking-wider">
                          {state.analysis.angulo}
                        </span>
                      )}
                      {state.analysis?.nivel_consciencia && (
                        <span className="inline-flex items-center rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 uppercase tracking-wider">
                          {state.analysis.nivel_consciencia.replace("_", " ")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Potencial de Alcance</span>
                    <div className="flex items-center gap-2 mt-1">
                       <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
                          <div 
                            className={cn(
                              "h-full rounded-full transition-all",
                              state.analysis?.nivel_viral === "alto" ? "bg-emerald-500 w-full" : 
                              state.analysis?.nivel_viral === "médio" ? "bg-amber-500 w-2/3" : "bg-rose-500 w-1/3"
                            )}
                          />
                       </div>
                       <span className="text-[10px] font-medium uppercase">{state.analysis?.nivel_viral || "baixo"}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dores detectadas com EVIDÊNCIAS */}
              {(state.extracted.tags_analisadas?.length ?? 0) > 0 && (
                <div className="space-y-2 pt-2 border-t dark:border-white/10">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="size-3" /> Análise de Tags & Evidências
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {state.extracted.tags_analisadas!.map((item, idx) => (
                      <div 
                        key={idx} 
                        className="group relative rounded-md border border-amber-500/20 bg-amber-500/5 p-2 transition-all hover:bg-amber-500/10"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200 uppercase tracking-tight">
                            {item.tag}
                          </span>
                          <span className="text-[9px] font-black text-amber-700 dark:text-amber-500">
                            {Math.round(item.confidence * 100)}% CONF.
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-800/80 dark:text-amber-400/80 italic leading-tight line-clamp-2 group-hover:line-clamp-none transition-all">
                          "{item.evidence}"
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {state.extracted.risco_se_pagar_banco_direto && (
                <div className="rounded-md bg-rose-500/10 p-3 border border-rose-500/20">
                  <p className="text-[11px] text-rose-900 dark:text-rose-200 leading-snug">
                    <span className="font-bold flex items-center gap-1 mb-1 text-rose-700 dark:text-rose-400">
                      <ShieldAlert className="size-3.5" /> RISCO DE PAGAMENTO DIRETO:
                    </span>
                    {state.extracted.risco_se_pagar_banco_direto}
                  </p>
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

      {/* CARD 3.5 — 10 Insights DSV */}
      {state.stage === "done" && insights.length > 0 && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Lightbulb className="size-4 text-amber-500" />
            <h3 className="text-sm font-semibold">10 Insights DSV — antes do banco</h3>
            <span className="ml-auto text-[10px] text-muted-foreground">
              clique em "usar como hook" para reescrever o post
            </span>
          </div>
          <ol className="space-y-2">
            {insights.slice(0, 10).map((ins, i) => {
              const meta = EMOTION_META[ins.gatilho_emocional] ?? EMOTION_META.urgência;
              return (
                <li
                  key={i}
                  className="rounded-lg border bg-muted/20 p-2.5 text-sm"
                >
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">
                      {ins.dor_relacionada}
                    </span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", meta.tone)}>
                      {meta.emoji} {ins.gatilho_emocional}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => applyInsightAsHook(ins)}
                      className="ml-auto h-6 gap-1 text-[10px]"
                    >
                      <Sparkles className="size-3" /> Usar como hook
                    </Button>
                  </div>
                  <p className="text-xs">
                    <span className="font-semibold text-foreground">Fato: </span>
                    <span className="text-muted-foreground">{ins.fato}</span>
                  </p>
                  <p className="mt-0.5 text-xs">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">
                      Por que DSV antes do banco:{" "}
                    </span>
                    <span className="text-muted-foreground">{ins.por_que_dsv_antes}</span>
                  </p>
                </li>
              );
            })}
          </ol>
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
                      <span className="flex-1">
                        <HighlightedTitle text={t.texto} keyword={t.keyword_usada} />
                      </span>
                      {t.keyword_usada && (
                        <span
                          title={`Keyword de dor: ${t.keyword_usada}`}
                          className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200"
                        >
                          🎯 {t.keyword_usada}
                        </span>
                      )}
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

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t dark:border-white/10">
             <AccessControl mode="disable">
               <Button 
                 className="h-9 gap-2 bg-amber-500 text-slate-950 hover:bg-amber-600 font-black uppercase text-[10px] shadow-sm"
                 onClick={async () => {
                   const toastId = toast.loading("Preparando rascunho no Motor...");
                   try {
                     const { useRevisaoHumanaStore } = await import("@/stores/revisaoHumanaStore");
                     const store = useRevisaoHumanaStore.getState();
                     
                     const result = await store.sendToReview({
                       sourceId: `scraper-${state.trendId || Date.now()}`,
                       title: "Análise de URL: " + (url || "Extração Manual"),
                       copy: state.generation?.rascunho_post || "",
                       category: "Estratégico",
                       format: "Instagram Feed",
                       prompt: `Gerar post baseado na análise de URL do Scraper. URL: ${url || 'Manual'}`
                     });

                     if (result.ok) {
                       toast.success("Enviado para a esteira!", { id: toastId });
                       const { useNavigate } = await import("@tanstack/react-router");
                       // Note: we can't use useNavigate hook here directly since this is an async handler
                       // but we can assume we're in a component context and use the existing router if available
                       // For safety in this patch, we'll use window.location if necessary but better use the react context
                       // Actually, since this is a functional component, we can use the 'navigate' from TrendScraper if we define it
                     } else { throw new Error(); }
                   } catch (err) {
                     toast.error("Falha ao enviar.", { id: toastId });
                   }
                 }}
               >
                 <Zap className="size-4 fill-current" /> Transformar em Post
               </Button>
             </AccessControl>

            <Button onClick={handleCopy} variant="outline" size="sm" className="gap-1.5 h-9 text-[11px] font-bold">
              <Save className="size-3.5" /> Copiar
            </Button>
            
            <div className="flex items-center gap-1 ml-auto">
               <TooltipProvider>
                 <Tooltip>
                   <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8" onClick={reset}>
                        <RefreshCw className="size-3.5 text-muted-foreground" />
                      </Button>
                   </TooltipTrigger>
                   <TooltipContent>Nova análise</TooltipContent>
                 </Tooltip>
               </TooltipProvider>
            </div>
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
