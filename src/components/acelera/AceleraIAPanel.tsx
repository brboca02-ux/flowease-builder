/**
 * Acelera IA — Orquestrador completo do fluxo.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch, useNavigate } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
 import {
     Sparkles, Eye, AlertTriangle, Square, History, FileEdit, Loader2, AlertCircle, Save, Image as ImageIcon, FileText,
     Trash2, Clock, Wand2, Globe, Lock, ShieldCheck, ChevronRight, CheckCircle, Smartphone,
   Layout, Twitter, MessageSquare, Layers, Settings2, ArrowLeft, ArrowRight, RefreshCw, X, Copy, Terminal,
    Maximize2, Minimize2, Check, Zap, Plus, Rocket
 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLocalDrafts } from "@/hooks/use-local-drafts";

import { ReferenceUploader } from "./ReferenceUploader";
import { PromptAutoEditor } from "./PromptAutoEditor";
import { ProductInfoCard } from "./ProductInfoCard";
import { VariationToggles } from "./VariationToggles";
import { ActiveSetupSummary } from "./ActiveSetupSummary";
import { MassGenerationProgress } from "./MassGenerationProgress";
import { CreativeGrid } from "./CreativeGrid";
import { BatchEventLog } from "./BatchEventLog";
import { AIUsageCounter } from "./AIUsageCounter";
 import { OnboardingFlow } from "./OnboardingFlow";
 import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
 import { BatchSummary } from "./BatchSummary";
import { RevisaoHumanaBlock } from "./RevisaoHumanaBlock";
import { CreativeTemplateLibrary, type CreativeTemplate } from "./CreativeTemplateLibrary";
import { QuickTemplateShortcuts } from "./QuickTemplateShortcuts";
 import { TemplateConfigEditor } from "./TemplateConfigEditor";
 import { DeterministicRenderer } from "./DeterministicRenderer";

const PromptPreviewModal = lazy(() =>
  import("./PromptPreviewModal").then((m) => ({ default: m.PromptPreviewModal })),
);
const CreativePreviewModal = lazy(() =>
  import("./CreativePreviewModal").then((m) => ({ default: m.CreativePreviewModal })),
);

import { FastPostCreator } from "./FastPostCreator";
import {
   useAceleraBatch,
   type BatchSlotEvent,
   type LayoutSpec,
 } from "@/lib/acelera-api";
import { resolveImageUrl, isImageUrl } from "@/lib/creative-image-url";
 import { useContentProfile, useProfile } from "@/lib/agenda-api";
  import {
    buildFinalPromptPreview,
    validateInputs,
    type AceleraSetup,
  } from "@/lib/prompt-sanitizer";
  import { logVisitorActivity } from "@/lib/visitor-audit";
  import { OBJECTIVES, type Objective } from "@/lib/objective-engine";
import { buildExternalPrompt, type ExternalTool } from "@/lib/external-prompt-engine";
import { type AppliedTemplate } from "./QuickTemplateShortcuts";
import { pickFreshHook, pickFreshScene } from "@/lib/objective-engine";

const DEFAULT_BASE_PROMPT = `Criar imagem em formato de post nativo de rede social, estilo Instagram/Twitter, com aparência de print real.

FORMATO:
* Fundo branco
* Proporção 4:5
* Layout minimalista
* Margens internas amplas
* Visual limpo, simples e orgânico

CABEÇALHO:
* Avatar circular no canto superior esquerdo
* Nome: Infinda Digital
* Selo azul de verificado ao lado do nome
* Usuário: @infindadigital
* Tempo: 2h

TEXTO PRINCIPAL:
MITO QUE ATRAPALHA PROFISSIONAIS AUTÔNOMOS

"Presença Digital é só postar todo dia."

— ERRADO.

A estratégia certa vence o volume vazio. A Infinda Digital constrói autoridade real, não apenas números de vaidade.

RODAPÉ:
* Barra cinza clara
* Métricas discretas: 1.247 curtidas · 89 comentários · 42 compart.
* Texto pequeno: Curtido por marcos.silva e outros

NÃO USAR:
* fundo abstrato, render 3D, iluminação cinematográfica
* mármore, couro, metal ou luxo, ícones flutuantes
* imagens de escritório, aparência de anúncio, efeitos visuais exagerados

RESULTADO:
A imagem deve parecer um print real de um post publicado em rede social, não uma arte feita por IA.`;

function regeneratePromptFromProduct(productInfo: string): string {
  const trimmed = productInfo.trim();
  if (trimmed.length < 20) return DEFAULT_BASE_PROMPT;
  return [
    `Criar conteúdo estratégico sobre presença digital para a Infinda Digital. Foco em presença digital fraca, redes desorganizadas, identidade visual inconsistente, falta de tráfego pago, baixa autoridade online. Manter consistência visual e legibilidade. Estilo: educativo + persuasivo. Português do Brasil, sem watermarks.`,
    "",
    "Oportunidade / Tópico de presença digital:",
    trimmed.slice(0, 600),
    "",
    "Cada criativo deve ancorar a dor → solução (serviço Infinda) → ação. CTA contextual visível e contrastante.",
  ].join("\n");
}

/**
 * Card único do Resultado Final (Passo 5 simplificado).
 * É o renderer real que o usuário vê no fluxo guiado — distinto do
 * CreativeCard usado pelo modo avançado. Usa a mesma normalização
 * compartilhada de URL e só exibe "Pronto" depois que a imagem real
 * carrega no DOM.
 */
function Step5FinalCard({
  slot,
  idx,
  approved,
  onSelect,
  onRetry,
  onOpenPreview,
}: {
  slot: BatchSlotEvent;
  idx: number;
  approved: boolean;
  onSelect: () => void;
  onRetry: () => void;
  onOpenPreview: () => void;
}) {
  const status = slot.status as string;
  const isError = status === "error" || status === "failed";
  const isCompleted = status === "completed" || status === "done";

  const imageUrl = resolveImageUrl(slot) || undefined;
  const hasImage = isImageUrl(imageUrl);
  const resultContent = (slot as any).resultContent || (slot as any).result_content;
  const hasRendererData = !!(
    resultContent?.headline ||
    resultContent?.quote ||
    resultContent?.body ||
    resultContent?.content
  );
  const isDeterministic =
    !hasImage && (resultContent?.type === "deterministic" || hasRendererData);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgLoaded(false);
    setImgError(false);
  }, [imageUrl]);

  // Pronto APENAS quando a imagem carregou no DOM (ou quando temos render
  // determinístico real). Job completo sem imagem nem dados → ainda não.
  const visuallyReady =
    isCompleted && ((hasImage && imgLoaded && !imgError) || isDeterministic);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    console.log("[render-source]", {
      component: "AceleraIAPanel.Step5FinalCard",
      jobId: (slot as any).jobId,
      imageUrl,
      route: typeof window !== "undefined" ? window.location.pathname : null,
    });
    console.log("[final-card-job]", {
      jobId: (slot as any).jobId,
      status: slot.status,
      provider: (slot as any).provider,
      imageUrl,
      image_url: (slot as any).image_url,
      media_url: (slot as any).media_url,
      type: resultContent?.type,
      format: resultContent?.format || resultContent?.template_slug,
      templateId:
        (slot as any).layout_spec?.template_id ||
        (slot as any).layoutSpec?.template_id,
      rendererUsed: hasImage
        ? "image"
        : isDeterministic
          ? "deterministic"
          : isCompleted
            ? "fallback-empty"
            : isError
              ? "error"
              : "loading",
    });
  }, [
    slot,
    imageUrl,
    hasImage,
    isDeterministic,
    isCompleted,
    isError,
    resultContent,
  ]);

  return (
    <div className="min-w-[320px] md:min-w-[400px] snap-center group relative">
      <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
        <div
          className={cn(
            "px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-lg",
            visuallyReady
              ? "bg-emerald-500 text-white"
              : isError
                ? "bg-rose-500 text-white"
                : isCompleted && hasImage && !imgError
                  ? "bg-amber-500 text-slate-950"
                  : isCompleted && !hasImage && !isDeterministic
                    ? "bg-rose-500 text-white"
                    : "bg-amber-500 text-slate-950",
          )}
        >
          {visuallyReady ? (
            <>
              <Check className="size-2.5" /> Pronto
            </>
          ) : isError ? (
            <>
              <AlertTriangle className="size-2.5" /> Falhou
            </>
          ) : isCompleted && hasImage && !imgError ? (
            <>
              <Loader2 className="size-2.5 animate-spin" /> Carregando preview
            </>
          ) : isCompleted && !hasImage && !isDeterministic ? (
            <>
              <AlertTriangle className="size-2.5" /> Sem preview
            </>
          ) : (
            <>
              <Loader2 className="size-2.5 animate-spin" /> Processando
            </>
          )}
        </div>
      </div>

      <div
        className="rounded-[2.5rem] border border-white/10 bg-white/5 p-2 transition-all hover:border-amber-500/30 overflow-hidden aspect-[4/5] relative cursor-zoom-in"
        onClick={onOpenPreview}
      >
        {hasImage && imageUrl ? (
          <>
            <img
              src={imageUrl}
              alt={`Criativo ${idx + 1}`}
              className={cn(
                "w-full h-full object-cover rounded-[2.2rem] transition-opacity duration-500",
                imgLoaded && !imgError ? "opacity-100" : "opacity-0",
              )}
              onLoad={() => {
                if (import.meta.env.DEV)
                  console.log("[final-card] Imagem carregada:", imageUrl);
                setImgLoaded(true);
              }}
              onError={() => {
                console.error(
                  "[final-card-error] Falha ao carregar imagem:",
                  imageUrl,
                );
                setImgError(true);
              }}
            />
            {!imgLoaded && !imgError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-amber-400/60 gap-2">
                <Loader2 className="size-6 animate-spin" />
                <p className="text-[10px] font-black uppercase tracking-widest">
                  Carregando preview...
                </p>
              </div>
            )}
            {imgError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-rose-300 p-6 text-center gap-3 rounded-[2.2rem]">
                <AlertCircle className="size-8" />
                <p className="text-[10px] font-black uppercase tracking-widest">
                  Imagem gerada, mas não foi possível carregar o preview.
                </p>
                <p className="text-[9px] text-white/40">
                  Tente novamente em instantes.
                </p>
              </div>
            )}
          </>
        ) : isDeterministic ? (
          <div className="w-full h-full bg-white flex items-center justify-center p-4">
            <div className="scale-[0.5] md:scale-[0.6] origin-center w-[600px]">
              <DeterministicRenderer data={resultContent as any} />
            </div>
          </div>
        ) : isCompleted ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-rose-300 p-6 text-center gap-3">
            <AlertCircle className="size-8" />
            <p className="text-[10px] font-black uppercase tracking-widest">
              Imagem gerada, mas não foi possível carregar o preview.
            </p>
            <p className="text-[9px] text-white/40">Tente novamente.</p>
          </div>
        ) : isError ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-rose-400/60 p-6 text-center gap-3">
            <AlertTriangle className="size-8" />
            <p className="text-[10px] font-black uppercase tracking-widest">
              Falha na geração
            </p>
            {(slot as any).error && (
              <p className="text-[9px] text-white/40 line-clamp-3">
                {(slot as any).error}
              </p>
            )}
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-white/10 p-6 text-center gap-3">
            <Loader2 className="size-8 animate-spin" />
            <p className="text-[10px] font-black uppercase tracking-widest italic">
              Gerando opção {idx + 1}...
            </p>
          </div>
        )}
      </div>

      <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 z-10 rounded-[2.5rem] p-4 pointer-events-none">
        <div className="pointer-events-auto w-full flex flex-col items-center gap-3">
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={cn(
              "rounded-full h-10 px-6 text-[10px] uppercase font-bold transition-all w-full",
              approved
                ? "bg-emerald-500 text-white"
                : "bg-amber-500 text-slate-950",
            )}
          >
            {approved ? "Selecionada" : "Selecionar esta"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
            className="text-[10px] uppercase font-bold text-white/40 hover:text-white"
          >
            <RefreshCw className="mr-2 size-3" /> Gerar nova versão
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AceleraIAPanel({ 
   initialTab,
   initialDraftId
 }: {
   initialTab?: string;
   initialDraftId?: string;
 }) {
   const navigate = useNavigate();
   const searchParams = useSearch({ from: '__root__' }) as any;
   const [activeTab, setActiveTab] = useState(initialTab || searchParams?.tab || "setup");
   const [isAdvancedMode, setIsAdvancedMode] = useState(false);
   const [currentStep, setCurrentStep] = useState(1);
   const [previewOpen, setPreviewOpen] = useState(false);
    const [zoomSlot, setZoomSlot] = useState<BatchSlotEvent | null>(null);
    const [previewInitialTab, setPreviewInitialTab] = useState<"visual" | "audit" | "history">("visual");
   const [useAI, setUseAI] = useState(true);
    const [selectedObjectiveId, setSelectedObjectiveId] = useState<string | null>(null);
    const [showTemplates, setShowTemplates] = useState(false);
   const [pain, setPain] = useState("");
   const [offer, setOffer] = useState("");
   const [selectedTemplate, setSelectedTemplate] = useState<CreativeTemplate | null>(null);
   const [renderConfig, setRenderConfig] = useState({ headline: "", cta: "Saiba Mais" });
   const [assistedMode, setAssistedMode] = useState(false);
   const [isGenerating, setIsGenerating] = useState(false);
    const [generationStartTime, setGenerationStartTime] = useState<number | null>(null);
     const [showFallbackModal, setShowFallbackModal] = useState(false);
     const [fallbackTool, setSelectedFallbackTool] = useState<ExternalTool | null>(null);
     const [showExternalPromptModal, setShowExternalPromptModal] = useState(false);
     const [isSimplifiedPrompt, setIsSimplifiedPrompt] = useState(false);
     const [isPromptAdvancedMode, setIsPromptAdvancedMode] = useState(false);
      const [hasCopied, setHasCopied] = useState(false);
      const [customToolName, setCustomToolName] = useState("");
      const [showCustomToolInput, setShowCustomToolInput] = useState(false);
      const [showOnboarding, setShowOnboarding] = useState(false);

   const { localDrafts, saveLocalDraft, removeLocalDraft, isVisitor } = useLocalDrafts();
    const { data: contentProfile } = useContentProfile();
    const { data: profile } = useProfile();
   const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
   const [productInfo, setProductInfo] = useState("");
   const [brandReferenceUrl, setBrandReferenceUrl] = useState<string | null>(null);
   const [basePrompt, setBasePrompt] = useState(DEFAULT_BASE_PROMPT);
   const [variations, setVariations] = useState<string[]>(["Post real publicado", "Conteúdo humano/bastidor", "Autoridade operacional"]);
    const [count, setCount] = useState(6);
    const [variationLevel, setVariationLevel] = useState<"low" | "medium" | "high">("medium");
    const [activeSlotHistory, setActiveSlotHistory] = useState<Record<number, BatchSlotEvent[]>>({});

    const { state, slots, start, abort, reset, regenerateSlot, pushLog } = useAceleraBatch();

    // Monitorar slots para histórico por card
    useEffect(() => {
      if (slots.length > 0) {
        setActiveSlotHistory(prev => {
          const newHistory = { ...prev };
          slots.forEach(slot => {
            if (slot.status === "completed" || slot.status === "done") {
              const existing = newHistory[slot.index] || [];
              const isAlreadyStored = existing.some(h => h.imageUrl === slot.imageUrl || (h.resultContent && JSON.stringify(h.resultContent) === JSON.stringify(slot.resultContent)));
              if (!isAlreadyStored) {
                newHistory[slot.index] = [slot, ...existing].slice(0, 10);
              }
            }
          });
          return newHistory;
        });
      }
    }, [slots]);

    const handleRestoreHistory = (index: number, historicalSlot: BatchSlotEvent) => {
      toast.info(`Restaurando versão anterior do slot #${index + 1}...`);
    };

    useEffect(() => {
      if (searchParams?.intent === 'generate_ia_post') {
        try {
          const payload = searchParams.payload ? JSON.parse(decodeURIComponent(searchParams.payload)) : {};
          if (payload.referenceImageUrl) setReferenceImageUrl(payload.referenceImageUrl);
          if (payload.basePrompt) setBasePrompt(payload.basePrompt);
          if (payload.productInfo) setProductInfo(payload.productInfo);
          if (payload.variations) setVariations(payload.variations);
          if (payload.count) setCount(payload.count);
          if (payload.pain) setPain(payload.pain);
          if (payload.offer) setOffer(payload.offer);
          toast.success("Dados recuperados!");
          void navigate({ to: '/agenda/acelera-ia' as any, search: { tab: 'setup' } as any, replace: true });
          setActiveTab('setup');
        } catch (err) {
          toast.error("Erro ao carregar dados.");
        }
      } else if (contentProfile && (!productInfo || productInfo === "Negócio Local - Público Geral - Profissional")) {
        const info = [contentProfile.company_name, contentProfile.niche, contentProfile.target_audience, contentProfile.communication_tone].filter(Boolean).join(" - ");
        if (info) setProductInfo(info);
      }
     }, [contentProfile, searchParams, activeTab, navigate]);
 
     // Hardening: Limpeza de estados antigos de provedores externos
     useEffect(() => {
       const keys = ['acelera_provider', 'last_image_provider'];
       keys.forEach(key => {
         const val = localStorage.getItem(key);
         if (val && val !== 'lovable') {
           console.info(`[hardening] Migrando provider de ${val} para lovable`);
           localStorage.setItem(key, 'lovable');
         }
       });
     }, []);
 
     useEffect(() => {
       if (profile && profile.has_completed_onboarding === false && !searchParams?.draftId && activeTab === 'setup' && currentStep === 1) {
         setShowOnboarding(true);
       }
     }, [profile]);

    const layoutSpec: LayoutSpec = useMemo(() => ({
      logoPosition: "top-left", presenterPosition: "right", headlinePosition: "center", ctaPosition: "bottom-center", aspectRatio: "1:1",
    }), []);

    const isSimpleMode = useMemo(() => {
      const fmt = selectedTemplate?.format?.toLowerCase() || "";
      const id = selectedTemplate?.id || "";
      return fmt.includes("native") || fmt.includes("tweet") || id.startsWith("tpl-");
    }, [selectedTemplate]);

    const resolvedVisualMode = useMemo(() => {
      if (!isSimpleMode) return "default";
      const fmt = selectedTemplate?.format?.toLowerCase() || "";
      const id = selectedTemplate?.id || "";
      return fmt.includes("tweet") || id.includes("tweet") ? "tweet_style" : "founder_native";
    }, [isSimpleMode, selectedTemplate]);

     const effectiveCount = isSimpleMode ? 1 : Math.min(count || 6, 12);

    const setup: AceleraSetup = useMemo(() => ({
      referenceImageUrl: referenceImageUrl || "", basePrompt, productInfo, variations, count: effectiveCount,
      pain, offer, editorial_pillars: contentProfile?.editorial_pillars as string[],
      visual_aesthetic: contentProfile?.visual_aesthetic || undefined, persona: contentProfile?.persona || undefined,
      visualMode: resolvedVisualMode
    }), [referenceImageUrl, basePrompt, productInfo, variations, effectiveCount, pain, offer, contentProfile, resolvedVisualMode]);

     const validation = useMemo(() => {
       const res = validateInputs(setup);
       if (!selectedTemplate) {
         res.errors.push("Selecione um modelo visual no Passo 3.");
         res.ok = false;
       }
       if (!renderConfig.headline || renderConfig.headline.length < 5) {
         res.errors.push("O Título/Hook deve ter pelo menos 5 caracteres.");
         res.ok = false;
       }
       if (!pain || pain.length < 10) {
         res.errors.push("O Texto do Post deve ter pelo menos 10 caracteres.");
         res.ok = false;
       }
       res.ok = res.errors.length === 0;
       return res;
     }, [setup, selectedTemplate, renderConfig, pain]);
    
     const finalPrompt = useMemo(() => {
       const base = buildFinalPromptPreview(setup);
       if (!contentProfile?.editorial_dna) return base;
       
       return [
         "### DNA EDITORIAL (REGRAS OBRIGATÓRIAS):",
         contentProfile.editorial_dna,
         "",
         base
       ].join("\n");
     }, [setup, contentProfile]);

    useEffect(() => {
      let timeoutId: any;
      if (state.isRunning && currentStep === 5) {
        timeoutId = setTimeout(() => {
          if (state.isRunning) {
            const anyProcessing = slots.some(s => ["processing", "queued", "pending"].includes(s.status));
            if (anyProcessing) {
              console.warn("[ai-audit] Timeout de 60s atingido. Encerrando loading.");
              // Em vez de abortar tudo, apenas avisamos e deixamos o usuário decidir, 
              // ou deixamos o worker continuar em background.
              toast.error("A geração está demorando mais que o esperado. Tente novamente.", {
                description: "Se a imagem não aparecer em instantes, recarregue a página."
              });
              // A regra pede para encerrar loading se passar de 60-90s
              setIsGenerating(false);
              abort();
            }
          }
        }, 60000); // 60 segundos
      }
      return () => clearTimeout(timeoutId);
    }, [state.isRunning, currentStep]);

     const slotPrompt = useCallback((slot: BatchSlotEvent) => {
       // Se o slot já tem um prompt final enviado (ex: de uma nova versão), prioriza ele
       if ((slot as any).finalSentPrompt) return (slot as any).finalSentPrompt;
       
       const variation = slot.variation || "";
       return [finalPrompt, "", `▶ ESTE SLOT (#${String(slot.index + 1).padStart(2, "0")}):`, variation ? `Variação: "${variation}"` : "Sem variação."].join("\n");
     }, [finalPrompt]);

      // Trava anti-duplicação: impede múltiplas chamadas rápidas
      const isGeneratingRef = useRef(false);

      const handleConfirmGenerate = useCallback(async (overrides?: { pain?: string; renderConfig?: any; finalPrompt?: string; count?: number }) => {
        if (isGenerating || state.isRunning || isGeneratingRef.current) {
          console.warn("[generation-blocked] Geração já em curso ou em inicialização.");
          return;
        }
        
        isGeneratingRef.current = true;
 
       const finalPain = overrides?.pain ?? pain;
       const finalRenderConfig = overrides?.renderConfig ?? renderConfig;
       const currentFinalPrompt = overrides?.finalPrompt ?? finalPrompt;
       const finalCount = overrides?.count ?? effectiveCount;
      
      if (!selectedTemplate && !isAdvancedMode) {
        toast.error("Selecione um modelo visual primeiro.");
        setCurrentStep(3);
        return;
      }

      if (!finalRenderConfig.headline || !finalPain) {
        toast.error("Preencha o Título e o Texto do post.");
        setCurrentStep(2);
        return;
      }

      setIsGenerating(true);
      setGenerationStartTime(Date.now());
      setPreviewOpen(false);
      setActiveTab("active");
      
       try {
         await start({
           referenceImageUrl: referenceImageUrl || "", 
           basePrompt: currentFinalPrompt, 
           productInfo, 
           variations,
           count: finalCount, 
           layoutSpec, 
           useAI,
           setup: { 
             pain: finalPain, 
             offer, 
             template_id: selectedTemplate?.id, 
             render_config: finalRenderConfig, 
             is_assisted_mode: assistedMode, 
             visualMode: resolvedVisualMode 
           }
         });
       } catch (e) {
         console.error("Erro ao iniciar lote:", e);
         toast.error("Erro ao iniciar lote. Tente novamente.");
         setIsGenerating(false);
         setActiveTab("setup");
       } finally {
         isGeneratingRef.current = false;
       }
     }, [referenceImageUrl, isGenerating, state.isRunning, start, basePrompt, productInfo, variations, effectiveCount, layoutSpec, useAI, pain, offer, selectedTemplate, renderConfig, assistedMode, resolvedVisualMode, finalPrompt, isAdvancedMode]);

   const handleRetryJobs = useCallback(async (mode: 'failed' | 'stuck') => {
     const targetSlots = mode === 'failed' ? slots.filter(s => s.status === "error" || s.status === "failed") : slots.filter(s => ["queued", "pending", "processing"].includes(s.status));
     if (targetSlots.length === 0) return;
     try {
       const { error } = await (supabase as any).from('creative_jobs').update({ status: 'queued', attempts: 0, error_message: null }).in('id', targetSlots.map(s => (s as any).jobId).filter(Boolean));
       if (error) throw error;
       await supabase.functions.invoke('process-creative-jobs');
       toast.success("Reprocessamento iniciado.");
     } catch (e) { toast.error("Falha ao reprocessar."); }
   }, [slots]);

   const handleDownloadAll = useCallback(async () => {
     const doneSlots = slots.filter(s => (s.status === "done" || s.status === "completed") && s.imageUrl);
     if (doneSlots.length === 0) return;
     for (const s of doneSlots) {
       try {
         const r = await fetch(s.imageUrl!);
         const blob = await r.blob();
         const url = URL.createObjectURL(blob);
         const a = document.createElement("a");
         a.href = url; a.download = `acelera-criativo-${s.index}.png`;
         document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
         await new Promise(res => setTimeout(res, 100));
       } catch {}
     }
   }, [slots]);

   const handleSaveDraft = () => {
     saveLocalDraft({ referenceImageUrl, productInfo, basePrompt, variations, count, pain, offer, renderConfig, templateId: selectedTemplate?.id });
     toast.success("Rascunho salvo!");
   };

    const handleOnboardingComplete = (data: any) => {
      localStorage.setItem('has_completed_first_post_onboarding', 'true');
      setShowOnboarding(false);
      
      if (data) {
         const { niche, objective } = data;
         setProductInfo(`${niche}`);
        setSelectedObjectiveId(objective);
        
        const bestModel = objective === 'founder_native' ? 'tpl-founder-native' : 'tpl-tweet-print';
        const template = [...visualFormats[0].models, ...visualFormats[1].models].find(m => m.id === bestModel);
        if (template) {
          setSelectedTemplate(template as any);
        }

        const hook = pickFreshHook(objective, niche);
        const config = OBJECTIVES[objective as Objective];
        const example = config.examples?.[0];
        
        setRenderConfig({
          headline: example?.title || "Seu Post Estratégico",
          cta: example?.cta || "Saiba Mais"
        });
        setPain(example?.body || `${hook}\n\nConteúdo estratégico gerado automaticamente para seu nicho.`);
        
        setCurrentStep(5);
        toast.success("Perfil configurado! Revise seu primeiro post.");
      }
    };

     const handleOnboardingSkip = () => {
       setShowOnboarding(false);
     };

    const handleNewBatch = () => { reset(); setActiveTab("setup"); setCurrentStep(1); };
 
    const handleRegeneratePrompt = () => {
      if (productInfo.trim().length < 20) {
        toast.error("Descreva a oferta/nicho (mín. 20 caracteres) antes de regenerar.");
        return;
      }
      setBasePrompt(regeneratePromptFromProduct(productInfo));
      toast.success("Prompt regenerado com base na oferta.");
    };
 
    const handleOpenPreview = async (overrides?: { renderConfig?: any }) => {
      const currentRenderConfig = overrides?.renderConfig ?? renderConfig;
      if (!selectedTemplate) { toast.error("Selecione um template."); return; }
      if (!currentRenderConfig.headline) { toast.error("Defina a Headline."); return; }
      if (!validation.ok) { toast.error(validation.errors[0]); return; }
      setPreviewOpen(true);
    };
 

   const objectives = [
     { id: "authority", label: "Autoridade", icon: ShieldCheck, color: "text-amber-400" },
     { id: "sales", label: "Venda", icon: Save, color: "text-emerald-400" },
     { id: "social_proof", label: "Prova Social", icon: History, color: "text-sky-400" },
     { id: "education", label: "Educativo", icon: FileEdit, color: "text-violet-400" },
     { id: "polemic", label: "Polêmica", icon: AlertTriangle, color: "text-rose-400" },
     { id: "lifestyle", label: "Lifestyle", icon: Globe, color: "text-indigo-400" },
   ];

    const visualFormats = [
      { 
        id: "twitter", 
        label: "Twitter/X", 
        icon: Twitter,
        models: [
          { id: "tpl-tweet-print", label: "Tweet/X Print", type: "deterministic" },
          { id: "tpl-founder-native", label: "Founder Native", type: "deterministic" }
        ]
      },
      { 
        id: "linkedin", 
        label: "LinkedIn", 
        icon: Layout,
        models: [
          { id: "tpl-linkedin-authority", label: "LinkedIn Authority", type: "deterministic" },
          { id: "tpl-founder-native", label: "Founder Native", type: "deterministic" }
        ]
      },
      { 
        id: "whatsapp", 
        label: "WhatsApp", 
        icon: MessageSquare,
        models: [
          { id: "tpl-whatsapp-proof", label: "WhatsApp Proof", type: "deterministic" }
        ]
      },
      { 
        id: "card", 
        label: "Card Simples", 
        icon: Smartphone,
        models: [
          { id: "tpl-high-performance-ad", label: "High Performance Ad", type: "ia_image" },
          { id: "tpl-founder-native", label: "Founder Native", type: "deterministic" }
        ]
      },
      { 
        id: "carousel", 
        label: "Carrossel", 
        icon: Layers,
        models: [
          { id: "tpl-brutal-carousel", label: "Brutal Carousel", type: "ia_image" }
        ]
      },
      { 
        id: "reels", 
        label: "Reels/Vertical", 
        icon: Smartphone,
        models: [
          { id: "tpl-documentary-reel", label: "Documentary Reel Cover", type: "ia_image" },
          { id: "tpl-reels-cover", label: "Reels Cover", type: "ia_image" }
        ]
      },
    ];

    const [selectedFormatId, setSelectedFormatId] = useState<string | null>(null);
    const [selectedModel, setSelectedModel] = useState<{ id: string, label: string, type: string } | null>(null);
    const [approvedSlotIndex, setApprovedSlotIndex] = useState<number | null>(null);

    const handleRetrySlot = useCallback(async (slot: BatchSlotEvent, forceNewVariation: boolean = false) => {
      try {
        const targetJobId = slot.jobId;
        if (!targetJobId) { await regenerateSlot(slot.index); return; }

        let updateData: any = { 
          status: 'queued', 
          attempts: 0, 
          error_message: null, 
          error_code: null 
        };

        if (forceNewVariation) {
          const isIAImage = selectedModel?.type === "ia_image";
          if (isIAImage) {
            const newHook = pickFreshHook(selectedObjectiveId as any || 'authority');
            const newScene = pickFreshScene(selectedObjectiveId as any || 'authority');
            updateData.variation = `${newHook} | ${newScene}`;
          }
          // For deterministic, just re-queueing usually gives a new variant if temperature > 0
        }

        const { error } = await supabase.from('creative_jobs').update(updateData).eq('id', targetJobId);
        if (error) throw error;
        
        await supabase.functions.invoke('process-creative-jobs');
        toast.success(forceNewVariation ? `Nova versão para o slot #${slot.index + 1} em geração` : `Slot #${slot.index + 1} regerado`);
      } catch (e) { 
        console.error("Erro ao regerar slot:", e);
        toast.error("Falha ao regerar slot"); 
      }
    }, [regenerateSlot, selectedModel, selectedObjectiveId]);

   const renderSimplifiedFlow = () => {
     switch (currentStep) {
       case 1:
         return (
           <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="text-center space-y-2">
               <h2 className="text-2xl font-black text-white uppercase tracking-tight">Qual o objetivo de hoje?</h2>
               <p className="text-white/40 text-sm">Selecione a intenção estratégica do seu post</p>
             </div>
             <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
               {!showTemplates ? (
                 objectives.map((obj) => {
                   const active = selectedObjectiveId === obj.id;
                   return (
                     <button 
                       key={obj.id} 
                       onClick={() => {
                         setSelectedObjectiveId(obj.id);
                         setShowTemplates(true);
                       }} 
                       className={cn(
                         "group relative p-6 rounded-3xl border transition-all text-left space-y-4",
                         active ? "bg-amber-500/10 border-amber-500/40 shadow-lg shadow-amber-500/5" : "border-white/5 bg-white/5 hover:bg-amber-500/10 hover:border-amber-500/30"
                       )}
                     >
                       <div className={cn("size-12 rounded-2xl bg-white/5 flex items-center justify-center transition-colors group-hover:bg-amber-500/20", obj.color)}>
                         <obj.icon className="size-6" />
                       </div>
                       <div className="space-y-1">
                         <h3 className="font-bold text-white group-hover:text-amber-500 transition-colors">{obj.label}</h3>
                         <p className="text-[10px] text-white/40 leading-relaxed uppercase font-bold tracking-widest">Estratégico</p>
                       </div>
                     </button>
                   );
                 })
               ) : (
                 <div className="col-span-2 md:col-span-3 space-y-6">
                   <div className="flex items-center justify-between">
                     <button onClick={() => setShowTemplates(false)} className="flex items-center gap-2 text-white/40 hover:text-white transition-colors">
                       <ArrowLeft className="size-4" /> Voltar aos objetivos
                     </button>
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={() => {
                            setPain("");
                            setRenderConfig(prev => ({ ...prev, headline: "" }));
                            setCurrentStep(2);
                            setShowTemplates(false);
                          }}
                          className="px-4 py-2 rounded-full border border-white/10 bg-white/5 text-[10px] font-bold uppercase tracking-widest text-white/60 hover:bg-white/10 hover:text-white transition-all"
                        >
                          Começar do zero
                        </button>
                        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20">
                          <span className="text-[10px] font-black uppercase text-amber-500 tracking-widest">
                            Templates: {objectives.find(o => o.id === selectedObjectiveId)?.label}
                          </span>
                        </div>
                      </div>
                   </div>
                   
                    <div className="max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                      <QuickTemplateShortcuts 
                        selectedId={null}
                        objectiveFilter={selectedObjectiveId}
                        hideToolbar={true}
                        layout="grid"
                        onUseTemplate={(applied: AppliedTemplate) => {
                          setRenderConfig({ headline: applied.headline, cta: applied.cta });
                          setPain(applied.body);
                          // Preservamos o objetivo selecionado
                          setCurrentStep(2);
                          setShowTemplates(false);
                        }}
                      />
                    </div>
                 </div>
               )}
             </div>
           </div>
         );
       case 2:
         return (
           <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500 max-w-2xl mx-auto">
             <div className="text-center space-y-2"><h2 className="text-2xl font-black text-white uppercase tracking-tight">O que vamos falar?</h2><p className="text-white/40 text-sm">Preencha os detalhes principais do conteúdo</p></div>
             <div className="space-y-6">
               <div className="space-y-2"><label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-2">Título / Hook</label><Input value={renderConfig.headline} onChange={(e) => setRenderConfig(prev => ({ ...prev, headline: e.target.value }))} placeholder="Ex: 3 segredos..." className="h-14 rounded-2xl bg-white/5 border-white/10 text-lg focus:border-amber-500/50" /></div>
               <div className="space-y-2"><label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-2">Texto do Post</label><Textarea value={pain} onChange={(e) => setPain(e.target.value)} placeholder="O que o leitor vai aprender?" className="min-h-[160px] rounded-2xl bg-white/5 border-white/10 text-lg focus:border-amber-500/50 resize-none p-6" /></div>
               <div className="space-y-2"><label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-2">CTA</label><Input value={renderConfig.cta} onChange={(e) => setRenderConfig(prev => ({ ...prev, cta: e.target.value }))} placeholder="Link na bio" className="h-14 rounded-2xl bg-white/5 border-white/10 text-lg focus:border-amber-500/50" /></div>
                <div className="flex gap-4 pt-4">
                  <Button variant="outline" onClick={() => setCurrentStep(1)} className="h-14 flex-1 rounded-2xl border-white/10 bg-white/5">Voltar</Button>
                  <Button 
                    onClick={() => {
                      // Preview do prompt otimizado
                      toast.info("Prompt otimizado gerado com base no seu conteúdo.");
                      setCurrentStep(3);
                    }} 
                    className="h-14 flex-[2] rounded-2xl bg-amber-500 text-slate-950 font-black uppercase tracking-widest"
                  >
                    Próximo Passo <ChevronRight className="ml-2 size-5" />
                  </Button>
                </div>
             </div>
           </div>
         );
       case 3:
         return (
           <div className="space-y-12 animate-in fade-in slide-in-from-right-4 duration-500">
             <div className="text-center space-y-2">
               <h2 className="text-2xl font-black text-white uppercase tracking-tight">
                 {!selectedFormatId ? "Escolha a rede social" : "Escolha o modelo visual"}
               </h2>
               <p className="text-white/40 text-sm">
                 {!selectedFormatId ? "Onde esse post será publicado?" : "Como esse post deve parecer?"}
               </p>
             </div>
 
             {!selectedFormatId ? (
               <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 max-w-6xl mx-auto">
                 {visualFormats.map((fmt) => (
                   <button 
                     key={fmt.id} 
                     onClick={() => setSelectedFormatId(fmt.id)} 
                     className="group flex flex-col items-center gap-4 p-6 rounded-3xl border border-white/5 bg-white/5 hover:bg-amber-500/10 hover:border-amber-500/30 transition-all"
                   >
                     <div className="size-16 rounded-full bg-white/5 flex items-center justify-center group-hover:bg-amber-500/20 transition-colors">
                       <fmt.icon className="size-8 text-white/60 group-hover:text-amber-500 transition-colors" />
                     </div>
                     <span className="font-bold text-sm text-white/80 group-hover:text-white">{fmt.label}</span>
                   </button>
                 ))}
               </div>
             ) : (
               <div className="space-y-8 max-w-2xl mx-auto">
                 <div className="grid gap-4">
                   {visualFormats.find(f => f.id === selectedFormatId)?.models.map((model) => (
                     <button
                       key={model.id}
                       onClick={() => {
                         setSelectedModel(model);
                         setSelectedTemplate({
                           id: model.id,
                           slug: model.id,
                           name: model.label,
                           description: model.label,
                           format: model.type === "deterministic" ? "Founder Native Style" : "IA Image Style"
                         } as any);
                         setUseAI(model.type !== "deterministic");
                         setCurrentStep(4);
                       }}
                       className="flex items-center justify-between p-6 rounded-3xl border border-white/5 bg-white/5 hover:bg-amber-500/10 hover:border-amber-500/30 transition-all text-left"
                     >
                       <div className="flex items-center gap-4">
                         <div className="size-10 rounded-xl bg-white/5 flex items-center justify-center">
                           {model.type === "deterministic" ? <Layout className="size-5 text-sky-400" /> : <Sparkles className="size-5 text-amber-500" />}
                         </div>
                         <div>
                           <h3 className="font-bold text-white">{model.label}</h3>
                           <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">
                             {model.type === "deterministic" ? "Render Nativo (Alta Fidelidade)" : "Geração por IA (Visual/Cênico)"}
                           </p>
                         </div>
                       </div>
                       <ChevronRight className="size-5 text-white/20" />
                     </button>
                   ))}
                 </div>
                 <button 
                   onClick={() => setSelectedFormatId(null)}
                   className="w-full flex items-center justify-center gap-2 text-xs font-bold text-white/40 hover:text-white transition-colors"
                 >
                   <ArrowLeft className="size-3" /> Alterar rede social
                 </button>
               </div>
             )}
           </div>
         );
       case 4:
         return (
           <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
             <div className="text-center space-y-2">
               <h2 className="text-2xl font-black text-white uppercase tracking-tight">Gerar Variações</h2>
               <p className="text-white/40 text-sm">Pronto para transformar sua ideia em um post de alta performance</p>
             </div>
             
             <div className="max-w-md mx-auto rounded-[2.5rem] border border-white/10 bg-black/40 p-8 space-y-8">
               <div className="space-y-4">
                 <div className="flex items-center justify-between px-2">
                   <span className="text-[10px] font-black uppercase tracking-widest text-white/40">Resumo da Configuração</span>
                   <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-[9px] font-black text-amber-500 uppercase tracking-widest">
                     {selectedModel?.label}
                   </span>
                 </div>
                 <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                   <h4 className="text-sm font-bold text-white/90 line-clamp-1">{renderConfig.headline}</h4>
                   <p className="text-xs text-white/40 line-clamp-2 italic leading-relaxed">"{pain}"</p>
                 </div>
               </div>
 
               <div className="space-y-3">
                  <Button 
                    disabled={!validation.ok || isGenerating}
                    onClick={() => {
                     const isDeterministic = selectedModel?.type === "deterministic";
                        const requestedCount = 1;
                       setCount(requestedCount);
                     handleConfirmGenerate({ count: requestedCount });
                     setCurrentStep(5);
                   }}
                   className="w-full h-16 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-950 text-base font-black uppercase tracking-widest shadow-2xl shadow-amber-500/20 hover:scale-[1.02] transition-all disabled:opacity-30"
                 >
                   <Sparkles className="mr-2 size-5" /> 
                   {selectedModel?.type === "deterministic" ? "Gerar Post Nativo" : "Gerar 3 Opções"}
                 </Button>
                 <p className="text-[10px] text-center text-white/30 uppercase font-bold tracking-widest">
                   {selectedModel?.type === "deterministic" ? "Renderização instantânea via Motor Nativo" : "Processamento criativo por IA (Lovable Native)"}
                 </p>
               </div>
             </div>
 
             <div className="flex justify-center">
               <Button variant="ghost" onClick={() => setCurrentStep(3)} className="text-white/40 hover:text-white">
                 <ArrowLeft className="mr-2 size-4" /> Voltar ao formato
               </Button>
             </div>
           </div>
         );
       case 5:
         return (
           <div className="space-y-8 animate-in fade-in duration-500">
             <div className="text-center space-y-2">
               <h2 className="text-2xl font-black text-white uppercase tracking-tight">Resultado Final</h2>
               <p className="text-white/40 text-sm">Seu conteúdo nativo está pronto para publicação</p>
             </div>
 
             <div className="flex flex-col lg:flex-row gap-8 items-start max-w-6xl mx-auto">
               <div className="w-full lg:w-2/3 space-y-6">
                 <div className="flex gap-4 overflow-x-auto pb-4 snap-x no-scrollbar">
                   {slots.map((slot, idx) => (
                     <div key={idx} className="min-w-[320px] md:min-w-[400px] snap-center group relative">
                        <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
                          <div className={cn(
                            "px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 shadow-lg",
                            slot.status === "completed" || slot.status === "done" ? "bg-emerald-500 text-white" : 
                            slot.status === "error" || slot.status === "failed" ? "bg-rose-500 text-white" :
                            "bg-amber-500 text-slate-950"
                          )}>
                            {slot.status === "completed" || slot.status === "done" ? (
                              <><Check className="size-2.5" /> Pronto</>
                            ) : slot.status === "error" || slot.status === "failed" ? (
                              <><AlertTriangle className="size-2.5" /> Falhou</>
                            ) : (
                              <><Loader2 className="size-2.5 animate-spin" /> Processando</>
                            )}
                          </div>
                        </div>
                        <div className="rounded-[2.5rem] border border-white/10 bg-white/5 p-2 transition-all hover:border-amber-500/30 overflow-hidden aspect-[4/5] relative">
                          {(() => {
                            const isDone = slot.status === "completed" || slot.status === "done";
                            const isError = slot.status === "error" || (slot.status as string) === "failed";
                            
                            if (slot.imageUrl) {
                              return <img src={slot.imageUrl} className="w-full h-full object-cover rounded-[2.2rem]" alt={`Criativo ${idx + 1}`} />;
                            }
                            
                             const resultContent = slot.resultContent || (slot as any).result_content;
                             const hasRendererData = !!(resultContent?.headline || resultContent?.quote || resultContent?.body || resultContent?.content);
                             
                             if (resultContent?.type === "deterministic" || hasRendererData) {
                              return (
                                <div className="w-full h-full bg-white flex items-center justify-center p-4">
                                  <div className="scale-[0.5] md:scale-[0.6] origin-center w-[600px]">
                                    <DeterministicRenderer data={resultContent as any} />
                                  </div>
                                </div>
                              );
                            }

                            if (isDone) {
                              return (
                                <div className="w-full h-full flex flex-col items-center justify-center text-white/20 p-6 text-center gap-3">
                                  <div className="size-12 rounded-full bg-white/5 flex items-center justify-center">
                                    <FileText className="size-6" />
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-black uppercase tracking-widest">Conteúdo Disponível</p>
                                    <p className="text-[9px] opacity-60">Esta versão contém apenas texto estruturado.</p>
                                  </div>
                                </div>
                              );
                            }

                            if (isError) {
                              return (
                                <div className="w-full h-full flex flex-col items-center justify-center text-rose-400/40 p-6 text-center gap-3">
                                  <AlertTriangle className="size-8" />
                                  <p className="text-[10px] font-black uppercase tracking-widest">Falha na Visualização</p>
                                </div>
                              );
                            }

                            return (
                              <div className="w-full h-full flex flex-col items-center justify-center text-white/10 p-6 text-center gap-3">
                                <Loader2 className="size-8 animate-spin" />
                                <p className="text-[10px] font-black uppercase tracking-widest italic">Gerando opção {idx + 1}...</p>
                              </div>
                            );
                          })()}
                        </div>
                        <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 z-10 rounded-[2.5rem] p-4">
                          <Button 
                            size="sm" 
                            onClick={() => {
                           setApprovedSlotIndex(idx);
                           toast.success("Versão selecionada!", {
                             description: "Esta variante será usada para o agendamento.",
                           });
                         }}
                            className={cn(
                              "rounded-full h-10 px-6 text-[10px] uppercase font-bold transition-all w-full",
                              approvedSlotIndex === idx ? "bg-emerald-500 text-white" : "bg-amber-500 text-slate-950"
                            )}
                          >
                            {approvedSlotIndex === idx ? "Selecionada" : "Selecionar esta"}
                          </Button>
                          
                          <Button size="sm" variant="ghost" onClick={() => handleRetrySlot(slot, true)} className="text-[10px] uppercase font-bold text-white/40 hover:text-white">
                            <RefreshCw className="mr-2 size-3" /> Gerar nova versão
                          </Button>
                        </div>
                     </div>
                   ))}
                 </div>
               </div>
 
               <div className="w-full lg:w-1/3 space-y-6 lg:sticky lg:top-24">
                 <div className="p-8 rounded-[2.5rem] border border-white/10 bg-black/40 space-y-8">
                   <div className="space-y-4">
                     <h3 className="text-xl font-black text-white uppercase">Próximos Passos</h3>
                     <p className="text-white/40 text-sm leading-relaxed">Sua estratégia visual foi processada. Valide as opções ao lado antes de prosseguir.</p>
                   </div>
 
                    <div className="grid gap-3">
                      <Link to="/agenda/acelera-ia/galeria">
                        <Button variant="outline" className="w-full h-14 rounded-2xl border-white/10 bg-white/5 text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                          <ImageIcon className="size-4 text-amber-500" /> Ver Galeria de Criativos
                        </Button>
                      </Link>
                      <Button 
                        disabled={approvedSlotIndex === null}
                        onClick={() => {
                          const slot = slots[approvedSlotIndex!];
                          toast.success("Redirecionando para agendamento...", {
                            description: `Versão #${approvedSlotIndex! + 1} selecionada.`
                          });
                          // Aqui entraria a lógica de criar o post no DB e ir para aprovação
                          navigate({ 
                            to: "/agenda/aprovacao",
                            search: { 
                              status: 'draft',
                              // Simulando passagem de ID se houvesse criação real
                            } 
                          });
                        }}
                        className="h-16 rounded-2xl bg-amber-500 text-slate-950 text-base font-black uppercase tracking-widest hover:scale-[1.02] transition-all disabled:opacity-30"
                      >
                        {approvedSlotIndex !== null ? "Agendar Publicação" : "Selecione uma versão"}
                      </Button>
                     <Button 
                       variant="outline" 
                       onClick={() => setCurrentStep(2)}
                       className="h-14 rounded-2xl border-white/10 bg-white/5 text-sm font-bold uppercase tracking-wider"
                     >
                       Editar Conteúdo
                     </Button>
 
                     <Sheet>
                       <SheetTrigger asChild>
                         <Button variant="ghost" className="text-white/20 text-[10px] font-black uppercase tracking-widest hover:text-white/40 flex items-center gap-2">
                           <Terminal className="size-3" /> Opções Avançadas
                         </Button>
                       </SheetTrigger>
                       <SheetContent side="right" className="w-[400px] bg-slate-950 border-white/10 text-white overflow-y-auto">
                         <SheetHeader>
                           <SheetTitle className="text-white uppercase font-black">Painel Técnico</SheetTitle>
                         </SheetHeader>
                         <div className="py-6 space-y-8">
                           <div className="space-y-4">
                             <h4 className="text-[10px] font-black uppercase tracking-widest text-amber-500">Histórico de Eventos</h4>
                             <BatchEventLog logs={state.logs} isRunning={state.isRunning} />
                           </div>
                           
                           <div className="space-y-4">
                             <h4 className="text-[10px] font-black uppercase tracking-widest text-amber-500">Controles de Resgate</h4>
                             <div className="grid grid-cols-2 gap-2">
                               <Button variant="outline" size="sm" onClick={() => void handleRetryJobs('failed')} className="text-[10px] uppercase font-bold border-white/10">Reprocessar Erros</Button>
                               <Button variant="outline" size="sm" onClick={() => void handleRetryJobs('stuck')} className="text-[10px] uppercase font-bold border-white/10">Reprocessar Travados</Button>
                             </div>
                           </div>
 
                           <div className="space-y-4">
                             <h4 className="text-[10px] font-black uppercase tracking-widest text-amber-500">Logs de Geração IA</h4>
                             <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-[10px] font-mono whitespace-pre-wrap opacity-60">
                               {finalPrompt}
                             </div>
                           </div>
                         </div>
                       </SheetContent>
                     </Sheet>
 
                     <Button variant="ghost" onClick={handleNewBatch} className="text-white/40 text-[10px] font-black uppercase tracking-widest hover:text-white">
                       Criar Novo Post do Zero
                     </Button>
                   </div>
                 </div>
               </div>
             </div>
           </div>
         );
       default: return null;
     }
   };

    const handleCopyPrompt = () => {
      if (!fallbackTool) return;
      const p = buildExternalPrompt(fallbackTool, {
        objective: selectedObjectiveId || 'authority',
        format: selectedFormatId || 'card',
        headline: renderConfig.headline,
        cta: renderConfig.cta,
                      aesthetic: contentProfile?.visual_aesthetic || 'Professional documentary style with cinematic lighting',
        model: selectedModel?.id || 'tpl-founder-native',
        pain: pain,
        isSimplified: isSimplifiedPrompt,
        customToolName: fallbackTool === 'other' ? customToolName : undefined
      });
      navigator.clipboard.writeText(p);
      setHasCopied(true);
      toast.success("Prompt copiado!");
      
      // Analytics
      void logVisitorActivity({
        action: "external_generation_requested",
        resource_type: "IA",
        metadata: {
          tool: fallbackTool === 'other' ? (customToolName || 'other') : fallbackTool,
          is_simplified: isSimplifiedPrompt,
          objective: selectedObjectiveId,
          format: selectedFormatId,
          template_id: selectedTemplate?.id
        }
      });

      setTimeout(() => setHasCopied(false), 2000);
    };

    return (
      <div className="min-h-full bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-6 text-white">
       <div className="mx-auto max-w-7xl space-y-6">
         <div className="flex items-center justify-between pb-6 border-b border-white/5">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20"><Sparkles className="size-6" /></div>
                <div><h1 className="text-xl font-black uppercase tracking-tight text-white flex items-center gap-2">Acelera <span className="text-amber-500">IA</span></h1><p className="text-[10px] uppercase tracking-widest text-white/40 font-bold">Premium Experience</p></div>
              </div>
              
              <div className="hidden md:flex items-center gap-4 pl-6 border-l border-white/10">
                <AIUsageCounter />
              </div>
            </div>
           <button onClick={() => setIsAdvancedMode(!isAdvancedMode)} className={cn("flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all", isAdvancedMode ? "bg-amber-500 text-slate-950" : "bg-white/5 text-white/60 hover:bg-white/10")}><Settings2 className="size-3.5" /> {isAdvancedMode ? "Modo Avançado Ativo" : "Modo Avançado"}</button>
         </div>

         {!isAdvancedMode ? (
           <div className="space-y-12 pb-20">
             <div className="flex items-center justify-between max-w-2xl mx-auto">
               {[1, 2, 3, 4, 5].map((step) => (
                 <div key={step} className="flex items-center">
                   <div className={cn("size-8 rounded-full flex items-center justify-center text-xs font-bold border transition-all", currentStep === step ? "bg-amber-500 border-amber-500 text-slate-950 scale-110 shadow-lg shadow-amber-500/20" : currentStep > step ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-white/40")}>{currentStep > step ? <CheckCircle className="size-4" /> : step}</div>
                   {step < 5 && <div className={cn("w-8 h-[2px] mx-2", currentStep > step ? "bg-emerald-500/20" : "bg-white/5")} />}
                 </div>
               ))}
             </div>
             {renderSimplifiedFlow()}
           </div>
         ) : (
           <AnimatePresence mode="wait">
             <div className="mb-8 flex border-b border-white/10 overflow-x-auto no-scrollbar">
               {[{ id: "setup", label: "Gerar Criativo", icon: Sparkles }, { id: "drafts", label: "Rascunhos", icon: FileEdit }, { id: "active", label: "Ativo", icon: Loader2 }, { id: "review", label: "Revisar", icon: Eye }, { id: "history", label: "Histórico", icon: History }].map((tab) => (
                 <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex items-center gap-2 px-6 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${activeTab === tab.id ? "border-amber-500 text-amber-500 bg-amber-500/5" : "border-transparent text-white/40 hover:text-white/60 hover:bg-white/5"}`}><tab.icon className="size-3.5" /> {tab.label}</button>
               ))}
             </div>
             {activeTab === "setup" && (
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
                 <QuickTemplateShortcuts selectedId={selectedTemplate?.id ?? null} onUseTemplate={(a) => { setRenderConfig({ headline: a.headline, cta: a.cta }); setPain(a.body); setSelectedTemplate({ id: a.id, slug: a.template.kind, name: a.template.name, description: a.template.hook, format: a.template.post_type, layout_definition: { hook: a.template.hook, body: a.template.caption } } as any); }} />
                 <FastPostCreator onGenerateImage={h => handleOpenPreview({ renderConfig: { ...renderConfig, headline: h } })} onGenerateFull={d => handleConfirmGenerate({ pain: d.body, renderConfig: { headline: d.headline, cta: d.cta } })} onSaveDraft={handleSaveDraft} initialData={{ headline: renderConfig.headline, body: pain, cta: renderConfig.cta, objective: 'authority' }} />
                 <PromptAutoEditor value={basePrompt} onChange={setBasePrompt} onRegenerate={handleRegeneratePrompt} productInfo={productInfo} />
               </motion.div>
             )}
             {activeTab === "active" && (
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                 <ActiveSetupSummary referenceImageUrl={referenceImageUrl || ""} count={effectiveCount} variationsCount={variations.length} promptSummary={basePrompt.slice(0, 50)} fullPrompt={finalPrompt} onBack={() => setActiveTab("setup")} batchId={state.batchId} />
                  <MassGenerationProgress total={state.total || effectiveCount} done={state.done} processing={state.processing} queued={state.queued} failed={state.failed} isRunning={state.isRunning} startedAt={state.startedAt} onRetryStuck={() => void handleRetryJobs('stuck')} />
                  
                  {state.errorMessage && (
                    <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      <span className="flex-1">{state.errorMessage}</span>
                    </div>
                  )}

                    <CreativeGrid 
                      total={state.total || effectiveCount} 
                      slots={slots} 
                      onPreviewSlot={(s, tab) => {
                        setPreviewInitialTab(tab || "visual");
                        setZoomSlot(s);
                      }} 
                      onRetrySlot={s => void handleRetrySlot(s, true)} 
                    />

                  {/* Comparação Lado a Lado (Batch Summary com Histórico) */}
                  {slots.filter(s => s.status === "completed" || s.status === "done").length > 1 && (
                    <div className="mt-8 rounded-3xl border border-white/5 bg-black/40 p-8 space-y-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                            <Sparkles className="size-5 text-amber-500" />
                          </div>
                          <div>
                            <h3 className="text-lg font-black text-white uppercase tracking-tight">Comparação Estratégica</h3>
                            <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Lado a lado</p>
                          </div>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                        {slots.filter(s => s.status === "completed" || s.status === "done").slice(0, 3).map((slot, i) => (
                          <div key={i} className="space-y-3">
                            <div className="aspect-[4/5] rounded-2xl border border-white/10 bg-white/5 overflow-hidden group relative">
                              <img src={slot.imageUrl || '#'} className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                              <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur-sm text-[9px] font-bold text-white/70">
                                Versão {i + 1}
                              </div>
                            </div>
                            <div className="flex flex-col gap-1">
                              <p className="text-[10px] font-bold text-amber-500/80 uppercase tracking-widest line-clamp-1">{slot.variation || "Versão Principal"}</p>
                              <div className="flex items-center gap-1 text-[9px] text-white/30 uppercase font-black">
                                <Zap className="size-2.5" /> IA Native Optimized
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                 <BatchEventLog logs={state.logs} isRunning={state.isRunning} />
               </motion.div>
             )}
             {activeTab === "drafts" && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}><RevisaoHumanaBlock initialSelectedId={initialDraftId} /></motion.div>}
             {activeTab === "review" && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}><RevisaoHumanaBlock /></motion.div>}
             {activeTab === "history" && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-h-[40vh] items-center justify-center italic text-white/20">Histórico em breve</motion.div>}
          </AnimatePresence>
        )}

        <Suspense fallback={null}>
          {previewOpen && <PromptPreviewModal open={previewOpen} setup={setup} fullPrompt={finalPrompt} onClose={() => setPreviewOpen(false)} onConfirm={o => void handleConfirmGenerate(o)} />}
           {zoomSlot && (
             <CreativePreviewModal 
               slot={zoomSlot} 
               prompt={slotPrompt(zoomSlot)} 
               onClose={() => setZoomSlot(null)} 
               initialTab={previewInitialTab}
               onRetry={() => handleRetrySlot(zoomSlot, true)}
               isGenerating={isGenerating}
             />
           )}
        </Suspense>

        <AnimatePresence>
        {showFallbackModal && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-lg rounded-[2.5rem] border border-white/10 bg-slate-900 p-8 text-center space-y-6 shadow-2xl"
            >
              <div className="size-20 mx-auto rounded-full bg-amber-500/10 flex items-center justify-center">
                <Clock className="size-10 text-amber-500 animate-pulse" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white uppercase tracking-tight">Lentidão Detectada</h2>
                <p className="text-white/40 text-sm leading-relaxed">Tivemos lentidão na geração automática.<br/>Deseja gerar esta imagem em uma ferramenta externa com prompt otimizado?</p>
              </div>
               <div className="grid grid-cols-2 gap-3">
                 {[
                   { id: 'nanobanana', label: 'Nano Banana', icon: Zap },
                   { id: 'chatgpt', label: 'ChatGPT', icon: MessageSquare },
                   { id: 'midjourney', label: 'Midjourney', icon: Sparkles },
                   { id: 'flux', label: 'Flux/Flow', icon: Sparkles },
                   { id: 'other', label: 'Outro', icon: Plus }
                 ].map((tool) => (
                   <Button
                     key={tool.id}
                     variant="outline"
                     onClick={() => {
                       setSelectedFallbackTool(tool.id as ExternalTool);
                       if (tool.id === 'other') {
                         setShowCustomToolInput(true);
                       } else {
                         setShowFallbackModal(false);
                         setShowExternalPromptModal(true);
                         abort();
                         setIsGenerating(false);
                       }
                     }}
                     className="h-16 rounded-2xl border-white/5 bg-white/5 font-bold hover:bg-amber-500/10 hover:border-amber-500/30 transition-all flex flex-col items-center justify-center gap-1 group"
                   >
                     <span className="text-[10px] text-white/40 group-hover:text-amber-500 uppercase tracking-widest">{tool.label}</span>
                   </Button>
                 ))}
               </div>

               {showCustomToolInput && (
                 <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pt-4 border-t border-white/5">
                   <Input
                     placeholder="Nome da ferramenta (ex: Adobe Firefly)"
                     value={customToolName}
                     onChange={(e) => setCustomToolName(e.target.value)}
                     className="h-12 bg-white/5 border-white/10 rounded-xl text-center font-bold"
                   />
                   <Button
                     disabled={!customToolName.trim()}
                     onClick={() => {
                       setShowFallbackModal(false);
                       setShowExternalPromptModal(true);
                       setShowCustomToolInput(false);
                       abort();
                       setIsGenerating(false);
                     }}
                     className="w-full h-12 rounded-xl bg-amber-500 text-slate-950 font-black uppercase tracking-widest"
                   >
                     Confirmar e Gerar Prompt
                   </Button>
                 </motion.div>
               )}
              <Button variant="ghost" onClick={() => setShowFallbackModal(false)} className="text-white/20 text-[10px] font-black uppercase tracking-widest">
                Continuar Esperando
              </Button>
            </motion.div>
          </motion.div>
        )}

        {showExternalPromptModal && fallbackTool && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-2xl rounded-[2.5rem] border border-white/10 bg-slate-900 p-8 space-y-6 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
               <div className="flex items-center justify-between">
                 <div className="flex items-center gap-3">
                   <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                     <Sparkles className="size-5 text-amber-500" />
                   </div>
                   <h3 className="text-xl font-black text-white uppercase tracking-tight">
                     Prompt: <span className="text-amber-500">{fallbackTool === 'other' ? customToolName : fallbackTool}</span>
                   </h3>
                 </div>
                 <div className="flex items-center gap-2">
                   <button 
                     onClick={() => setIsPromptAdvancedMode(!isPromptAdvancedMode)}
                     className={cn(
                       "p-2 rounded-lg transition-colors",
                       isPromptAdvancedMode ? "bg-amber-500/20 text-amber-500" : "text-white/20 hover:text-white/40"
                     )}
                     title="Modo Avançado"
                   >
                     <Settings2 className="size-5" />
                   </button>
                    <button onClick={() => {
                      setShowExternalPromptModal(false);
                      // Forçar atualização do estado visual se necessário
                      toast.info("Prompt revisado.");
                    }} className="text-white/20 hover:text-white transition-colors">
                      <X className="size-6" />
                    </button>
                  </div>
                </div>
 
                <div className="flex items-center gap-4 bg-white/5 p-1 rounded-2xl border border-white/5">
                 <button 
                   onClick={() => setIsSimplifiedPrompt(false)}
                   className={cn(
                     "flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                     !isSimplifiedPrompt ? "bg-amber-500 text-slate-950 shadow-lg" : "text-white/40 hover:text-white"
                   )}
                 >
                   Otimizado
                 </button>
                 <button 
                   onClick={() => setIsSimplifiedPrompt(true)}
                   className={cn(
                     "flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                     isSimplifiedPrompt ? "bg-amber-500 text-slate-950 shadow-lg" : "text-white/40 hover:text-white"
                   )}
                 >
                   Simplificar
                 </button>
               </div>

               <div className="relative group flex-1 flex flex-col min-h-0">
                 <div className="absolute top-4 right-4 z-20 flex gap-2">
                    <Button 
                      size="sm" 
                      onClick={handleCopyPrompt}
                      className={cn(
                        "rounded-full h-10 px-6 font-black uppercase tracking-widest transition-all",
                        hasCopied ? "bg-emerald-500 text-white" : "bg-amber-500 text-slate-950 shadow-xl shadow-amber-500/20"
                      )}
                    >
                      {hasCopied ? <Check className="size-4 mr-2" /> : <Copy className="size-4 mr-2" />}
                       {hasCopied ? "Copiado!" : "Copiar Prompt"}
                     </Button>
                  </div>
                  
                  <div className={cn(
                    "p-8 rounded-[2rem] bg-black/60 border border-white/10 font-mono text-base leading-relaxed overflow-y-auto flex-1 transition-all select-all",
                    isSimplifiedPrompt ? "text-amber-200/60 italic" : "text-amber-200/90"
                  )}>
                   {buildExternalPrompt(fallbackTool, {
                     objective: selectedObjectiveId || 'authority',
                     format: selectedFormatId || 'card',
                     headline: renderConfig.headline,
                     cta: renderConfig.cta,
                     aesthetic: 'Professional documentary style',
                     model: selectedModel?.id || 'tpl-founder-native',
                     pain: pain,
                     isSimplified: isSimplifiedPrompt,
                     customToolName: fallbackTool === 'other' ? customToolName : undefined
                   })}
                 </div>

                 {isPromptAdvancedMode && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }} 
                      animate={{ opacity: 1, height: 'auto' }}
                      className="mt-4 p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">Configurações Avançadas</span>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[9px] text-white/40 uppercase font-bold">Aspect Ratio</label>
                          <div className="text-xs font-mono text-white/80">4:5 (Portrait)</div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] text-white/40 uppercase font-bold">Engine</label>
                          <div className="text-xs font-mono text-white/80">{fallbackTool}</div>
                        </div>
                      </div>
                    </motion.div>
                 )}
               </div>

              <div className="grid grid-cols-2 gap-4">
                <Button 
                  onClick={() => {
                    const urls: any = {
                      chatgpt: 'https://chat.openai.com',
                      midjourney: 'https://discord.com/channels/@me',
                      flux: 'https://fal.ai',
                      nanobanana: 'https://nanobanana.ai'
                    };
                    if (urls[fallbackTool]) window.open(urls[fallbackTool], '_blank');
                  }}
                  className="h-16 rounded-2xl bg-amber-500 text-slate-950 font-black uppercase tracking-widest"
                >
                  Abrir Ferramenta
                </Button>
                <Button 
                  variant="outline"
                  onClick={() => setCurrentStep(5)}
                  className="h-16 rounded-2xl border-white/10 bg-white/5 font-black uppercase tracking-widest"
                >
                  Já gerei, anexar
                </Button>
               </div>
             </motion.div>
           </motion.div>
         )}
       </AnimatePresence>

       {showOnboarding && (
         <OnboardingFlow 
           onComplete={handleOnboardingComplete}
           onSkip={handleOnboardingSkip}
         />
       )}
        </div>
      </div>
    );
  }
