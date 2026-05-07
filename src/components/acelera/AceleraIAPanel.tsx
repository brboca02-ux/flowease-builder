/**
 * Acelera IA — Orquestrador completo do fluxo.
 *
 * Estágios:
 *   "setup"  → Blocos 1 (imagem), 2 (prompt), 3 (produto), 4 (variações)
 *              → Botão "Visualizar prompt" abre PromptPreviewModal
 *              → Confirmação inicia o lote e transiciona para "active"
 *   "active" → ActiveSetupSummary (header compacto) + MassGenerationProgress (com ETA)
 *              + BatchEventLog (logs visíveis em tempo real)
 *              + CreativeGrid em tempo real (SSE + fallback realtime)
 *              + Retry de slot individual via /api/acelera/regenerate-slot
 *              + BatchSummary ao terminar (download all, retry failed, novo lote)
 *
 * UX premium:
 *   - Transição AnimatePresence slide+fade entre estágios
 *   - Skeletons com animação acelera-shimmer
 *   - Toasts em erros 429/402/genéricos (via useEffect, sem re-disparo)
 *   - Validação bloqueia geração se setup incompleto
 *   - Header com glow dourado pulsante quando isRunning
 *   - Anti black-box: cada evento aparece no log + cada erro é acionável
 */

 import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
 import { Link, useSearch, useNavigate } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
  import { Sparkles, Eye, AlertTriangle, Square, History, FileEdit, Loader2, AlertCircle, Save, Trash2, Clock, Wand2, Globe, Lock, ShieldCheck, ChevronRight, CheckCircle, Smartphone, Layout, Twitter, MessageSquare, Layers, Settings2, ArrowLeft, ArrowRight } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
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
import { BatchSummary } from "./BatchSummary";
import { RevisaoHumanaBlock } from "./RevisaoHumanaBlock";
import { CreativeTemplateLibrary, type CreativeTemplate } from "./CreativeTemplateLibrary";
import { QuickTemplateShortcuts, type AppliedTemplate } from "./QuickTemplateShortcuts";
 import { TemplateConfigEditor } from "./TemplateConfigEditor";
 import { SiteImportDialog } from "@/components/agenda/SiteImportDialog";
 import { ProfileProgressCard } from "@/components/profile/ProfileProgressCard";

// Code splitting: modais só baixam quando o usuário decide abrir.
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
 import { useContentProfile } from "@/lib/agenda-api";
import {
  buildFinalPromptPreview,
  validateInputs,
  type AceleraSetup,
} from "@/lib/prompt-sanitizer";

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
  const [useAI, setUseAI] = useState(true); // Default para motor de IA (Acelera IA)
  const [pain, setPain] = useState("");
  const [offer, setOffer] = useState("");
   const [selectedTemplate, setSelectedTemplate] = useState<CreativeTemplate | null>(null);
   const [renderConfig, setRenderConfig] = useState({ headline: "", cta: "Saiba Mais" });
   const [assistedMode, setAssistedMode] = useState(false);
   const [isGenerating, setIsGenerating] = useState(false);
   const [generationStartTime, setGenerationStartTime] = useState<number | null>(null);

  const { localDrafts, saveLocalDraft, removeLocalDraft, isVisitor } = useLocalDrafts();

  // Setup state
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const { data: contentProfile } = useContentProfile();
  const [productInfo, setProductInfo] = useState("");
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
          
          toast.success("Dados da ação anterior recuperados!");
          
          // Clean URL after consuming
          void navigate({ 
            to: '/agenda/acelera-ia' as any, 
            search: { tab: 'setup' } as any,
            replace: true 
          });
          setActiveTab('setup');
        } catch (err) {
          console.error("[AceleraIAPanel] Erro ao recuperar intent payload:", err);
          toast.error("Não foi possível carregar os dados da ação.");
        }
     } else if (contentProfile && (!productInfo || productInfo === "Negócio Local - Público Geral - Profissional")) {
       const info = [
         contentProfile.company_name,
         contentProfile.niche,
         contentProfile.target_audience,
         contentProfile.communication_tone
       ].filter(Boolean).join(" - ");
       if (info) setProductInfo(info);
     }
   }, [contentProfile, searchParams, activeTab, navigate]);

  const [basePrompt, setBasePrompt] = useState(DEFAULT_BASE_PROMPT);
  const [variations, setVariations] = useState<string[]>([
    "Minimalista e elegante",
    "Estilo high-tech futurista",
    "Vibrante e colorido",
  ]);
  const [count, setCount] = useState(6);

  const layoutSpec: LayoutSpec = useMemo(
    () => ({
      logoPosition: "top-left",
      presenterPosition: "right",
      headlinePosition: "center",
      ctaPosition: "bottom-center",
      aspectRatio: "1:1",
    }),
    [],
  );

  const isSimpleMode = useMemo(() => {
    const fmt = selectedTemplate?.format?.toLowerCase() || "";
    const id = selectedTemplate?.id || "";
    // Templates dinâmicos tpl-* sempre são Founder Native (deterministic renderer)
    return fmt.includes("native") || fmt.includes("tweet") || id.startsWith("tpl-");
  }, [selectedTemplate]);

  const resolvedVisualMode = useMemo(() => {
    if (!isSimpleMode) return "default";
    const fmt = selectedTemplate?.format?.toLowerCase() || "";
    const id = selectedTemplate?.id || "";
    return fmt.includes("tweet") || id.includes("tweet") ? "tweet_style" : "founder_native";
  }, [isSimpleMode, selectedTemplate]);

  const effectiveCount = isSimpleMode ? 1 : count;

  const setup: AceleraSetup = useMemo(
    () => ({
      referenceImageUrl: referenceImageUrl || "",
      basePrompt,
      productInfo,
      variations,
      count: effectiveCount,
      pain,
      offer,
      editorial_pillars: contentProfile?.editorial_pillars as string[],
      visual_aesthetic: contentProfile?.visual_aesthetic || undefined,
      persona: contentProfile?.persona || undefined,
      visualMode: resolvedVisualMode
    }),
    [referenceImageUrl, basePrompt, productInfo, variations, effectiveCount, pain, offer, contentProfile, resolvedVisualMode],
  );

   const validation = useMemo(() => {
     const res = validateInputs(setup);
     
     // Permitir continuar se houver productInfo mesmo que curto, se for originário de site
     const hasSiteData = !!contentProfile?.site_url;
     if (hasSiteData && res.errors.some(e => e.includes("20 caracteres"))) {
       res.errors = res.errors.filter(e => !e.includes("20 caracteres"));
       if (setup.productInfo.length < 5) {
         res.errors.push("Aguarde a importação do site ou descreva seu produto.");
       }
     }

     if (!selectedTemplate) {
       res.errors.push("Selecione um template de design para o lote.");
       res.ok = false;
     }
 
     if (!renderConfig.headline) {
       res.errors.push("Defina a Headline que será aplicada ao layout.");
       res.ok = false;
     }
 
     // Se não usar IA, pain e offer são obrigatórios
     if (!useAI) {
       if (!pain) res.errors.push("Defina a Dor principal para o motor determinístico.");
       if (!offer) res.errors.push("Defina a Oferta para o motor determinístico.");
       if (res.errors.length > 0) res.ok = false;
     }

     // Impact & Coherence Validations
     const isLowImpactPrompt = !basePrompt.toLowerCase().includes("impact") && !basePrompt.toLowerCase().includes("cinematic") && !basePrompt.toLowerCase().includes("dramatic");
     if (isLowImpactPrompt) {
       res.warnings.push("Impacto Visual: O prompt base parece genérico. Adicione termos como 'Alto Impacto' ou 'Chiaroscuro'.");
     }

     const isMissingStrategicData = !contentProfile?.persona || !contentProfile?.visual_aesthetic;
     if (isMissingStrategicData) {
       res.warnings.push("Perfil Incompleto: Usando fallbacks contextuais para Persona/Estética.");
     }

     res.ok = res.errors.length === 0;
     return res;
   }, [setup, useAI, selectedTemplate, renderConfig, contentProfile]);
  
  const finalPrompt = useMemo(() => buildFinalPromptPreview(setup), [setup]);

  const { state, slots, start, abort, reset, regenerateSlot } = useAceleraBatch();

  // Build a per-slot prompt for the lupa modal (mirrors backend convention).
  const slotPrompt = useCallback(
    (slot: BatchSlotEvent): string => {
      const variation = slot.variation || "";
      return [
        finalPrompt,
        "",
        `▶ ESTE SLOT (#${String(slot.index + 1).padStart(2, "0")}):`,
        variation ? `Variação aplicada: "${variation}"` : "Sem variação específica.",
      ].join("\n");
    },
    [finalPrompt],
  );

  // ----------- Toast em transições de erro (useEffect — não dispara em re-render) -----------
  // Usa ref para garantir 1 toast por código de erro, não a cada re-render.
  const lastErrorCodeRef = useRef<string | null>(null);
  const lastErrorMsgRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.errorCode && state.errorCode !== lastErrorCodeRef.current) {
      lastErrorCodeRef.current = state.errorCode;
      if (state.errorCode === "RATE_LIMIT") {
        toast.error("Limite de IA atingido — aguarde 30s e tente novamente.");
      } else if (state.errorCode === "PAYMENT_REQUIRED") {
        toast.error("Créditos esgotados — adicione créditos na sua workspace.");
      } else if (state.errorMessage) {
        toast.error(state.errorMessage);
      }
    } else if (
      !state.errorCode &&
      state.errorMessage &&
      state.errorMessage !== lastErrorMsgRef.current
    ) {
      lastErrorMsgRef.current = state.errorMessage;
      toast.error(state.errorMessage);
    }
    if (!state.errorCode) lastErrorCodeRef.current = null;
    if (!state.errorMessage) lastErrorMsgRef.current = null;
  }, [state.errorCode, state.errorMessage]);

  // ----------- Toast quando o lote termina com sucesso pleno -----------
  const completeAnnouncedRef = useRef<string | null>(null);
  useEffect(() => {
    const finishedKey = state.batchId && !state.isRunning && state.finishedAt
      ? `${state.batchId}:${state.finishedAt}`
      : null;
    if (!finishedKey || finishedKey === completeAnnouncedRef.current) return;
    completeAnnouncedRef.current = finishedKey;
    if (state.failed === 0 && state.done > 0) {
      toast.success(`Lote concluído — ${state.done}/${state.total} criativos prontos`);
    } else if (state.failed > 0 && state.done > 0) {
      toast.warning(
        `Lote parcial — ${state.done} OK, ${state.failed} falharam. Reprocessar disponível.`,
      );
    }
  }, [state.batchId, state.isRunning, state.finishedAt, state.done, state.failed, state.total]);

  // ----------- Handlers -----------

  function handleRegeneratePrompt() {
    if (productInfo.trim().length < 20) {
      toast.error("Descreva a oferta/nicho (mín. 20 caracteres) antes de regenerar.");
      return;
    }
    setBasePrompt(regeneratePromptFromProduct(productInfo));
    toast.success("Prompt regenerado com base na oferta.");
  }

  async function handleOpenPreview(overrides?: { renderConfig?: any }) {
    const currentRenderConfig = overrides?.renderConfig ?? renderConfig;
    
    // Validação local rápida
    if (!selectedTemplate) {
      toast.error("Selecione um template de design.");
      return;
    }
    if (!currentRenderConfig.headline) {
      toast.error("Defina a Headline do post.");
      return;
    }

    if (!validation.ok) {
      const first = validation.errors[0] || "Setup incompleto";
      toast.error(first);
      return;
    }

    // Envio assíncrono para o webhook do n8n conforme solicitado
    // Não usamos await para não bloquear a abertura do modal caso o webhook demore
    fetch("https://dsvsolucoes.app.n8n.cloud/webhook-test/15a408e3-0d59-4854-91fb-18b46bc6fe63", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      mode: 'no-cors', // Adicionado para evitar bloqueio por CORS no ambiente de teste
      body: JSON.stringify({
        event: "visualizar_prompt_final",
        timestamp: new Date().toISOString(),
        setup,
        finalPrompt,
        layoutSpec,
        source: "AceleraIAPanel"
      }),
    }).catch((err) => {
      console.error("Erro ao enviar dados para n8n:", err);
    });

    setPreviewOpen(true);
  }

  const handleConfirmGenerate = useCallback(async (overrides?: { pain?: string; renderConfig?: any; finalPrompt?: string }) => {
    const finalPain = overrides?.pain ?? pain;
    const finalRenderConfig = overrides?.renderConfig ?? renderConfig;
    const finalRefImage = referenceImageUrl || "";
    const currentFinalPrompt = overrides?.finalPrompt ?? finalPrompt;

    console.log("[AceleraIAPanel] handleConfirmGenerate chamado", {
      hasRefImage: !!finalRefImage,
      hasTemplate: !!selectedTemplate,
      isGenerating,
      isRunning: state.isRunning
    });

    if (isGenerating || state.isRunning) {
      toast.info("Geração em andamento...");
      return;
    }

    if (!finalRefImage && !selectedTemplate) {
      toast.error("Selecione um template ou envie uma imagem de referência.");
      return;
    }
    
    if (!finalRenderConfig.headline) {
      toast.error("Defina um título (headline) para o post.");
      return;
    }

     setIsGenerating(true);
     setGenerationStartTime(Date.now());
    setPreviewOpen(false);
    setActiveTab("active");
    
    try {
      await start({
        referenceImageUrl: finalRefImage,
        basePrompt: currentFinalPrompt, // Passando o prompt final completo aqui
        productInfo,
        variations,
        count: effectiveCount,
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
      console.error("[AceleraIAPanel] Erro fatal:", e);
      toast.error("Erro ao iniciar lote", { 
        description: e instanceof Error ? e.message : "Tente novamente." 
      });
      setIsGenerating(false);
      setActiveTab("setup");
    }
  }, [referenceImageUrl, isGenerating, state.isRunning, start, basePrompt, productInfo, variations, count, layoutSpec, useAI, pain, offer, selectedTemplate, renderConfig, assistedMode]);

  function handleBackToSetup() {
    if (state.isRunning) {
      const ok = window.confirm(
        "Geração em andamento. Voltar ao setup vai cancelar o que está em fila. Continuar?",
      );
      if (!ok) return;
      abort();
    }
    setActiveTab("setup");
  }

  function handleNewBatch() {
    reset();
    completeAnnouncedRef.current = null;
    lastErrorCodeRef.current = null;
    lastErrorMsgRef.current = null;
    setActiveTab("setup");
  }

  const handleRetrySlot = useCallback(async (slot: BatchSlotEvent) => {
    try {
      const targetJobId = slot.jobId;
      if (!targetJobId) {
        await regenerateSlot(slot.index);
        return;
      }

      const isFallbackBlocked = slot.errorCode === "ai_fallback_blocked";
      const toastMsg = isFallbackBlocked 
        ? `Reiniciando geração nativa para o slot #${String(slot.index + 1).padStart(2, "0")}...`
        : `Slot #${String(slot.index + 1).padStart(2, "0")} regerado`;

      const { error } = await supabase
        .from('creative_jobs')
        .update({ 
          status: 'queued', 
          attempts: 0, 
          error_message: null,
          error_code: null
        })
        .eq('id', targetJobId);

      if (error) throw error;

      await supabase.functions.invoke('process-creative-jobs');
      toast.success(toastMsg);
    } catch (e) {
      console.error("[handleRetrySlot] Erro:", e);
      toast.error(e instanceof Error ? e.message : "Falha ao regerar slot");
    }
  }, [regenerateSlot]);

  const handleRetryJobs = useCallback(async (mode: 'failed' | 'stuck') => {
    const targetSlots = mode === 'failed' 
      ? slots.filter((s) => s.status === "error" || s.status === "failed")
      : slots.filter((s) => s.status === "queued" || s.status === "pending" || s.status === "processing");
      
    if (targetSlots.length === 0) {
      if (mode === 'stuck') toast.info("Nenhum job travado detectado.");
      return;
    }

    const label = mode === 'failed' ? 'falhado(s)' : 'pendente(s)/travado(s)';
    toast.message(`Reprocessando ${targetSlots.length} slot(s) ${label}…`);
    
    try {
      // No novo sistema assíncrono, atualizamos os jobs para pending e chamamos o worker
      const { error } = await (supabase as any)
        .from('creative_jobs')
        .update({ status: 'queued', attempts: 0, error_message: null })
        .in('id', targetSlots.map(s => (s as any).jobId).filter(Boolean));
      
      if (error) throw error;
      
      await supabase.functions.invoke('process-creative-jobs');
      toast.success("Reprocessamento iniciado.");
    } catch (e) {
      toast.error("Falha ao reprocessar.");
    }
  }, [slots]);

  const handleDownloadAll = useCallback(async () => {
    const doneSlots = slots.filter((s) => (s.status === "done" || s.status === "completed") && s.imageUrl);
    if (doneSlots.length === 0) {
      toast.error("Nenhum criativo pronto para baixar");
      return;
    }
    toast.message(`Iniciando download de ${doneSlots.length} criativos…`);
    let ok = 0;
    let fail = 0;
    for (const s of doneSlots) {
      try {
        const r = await fetch(s.imageUrl!);
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `acelera-criativo-${String(s.index + 1).padStart(3, "0")}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        ok++;
        await new Promise((res) => setTimeout(res, 120));
      } catch {
        fail++;
      }
    }
    if (fail === 0) toast.success(`${ok} criativos baixados`);
    else toast.warning(`${ok} baixados, ${fail} falharam`);
  }, [slots]);

  const handleSaveDraft = useCallback(() => {
    if (!isVisitor) {
      toast.info("Rascunhos em nuvem estarão disponíveis em breve.");
      return;
    }
    
    saveLocalDraft({
      referenceImageUrl,
      productInfo,
      basePrompt,
      variations,
      count,
      pain,
      offer,
      renderConfig,
      templateId: selectedTemplate?.id
    });
    toast.success("Rascunho salvo localmente!");
  }, [isVisitor, saveLocalDraft, referenceImageUrl, productInfo, basePrompt, variations, count, pain, offer, renderConfig, selectedTemplate]);

  const handleLoadDraft = useCallback((draft: any) => {
    const s = draft.setup;
    setReferenceImageUrl(s.referenceImageUrl || null);
    setProductInfo(s.productInfo || "");
    setBasePrompt(s.basePrompt || DEFAULT_BASE_PROMPT);
    setVariations(s.variations || []);
    setCount(s.count || 6);
    setPain(s.pain || "");
    setOffer(s.offer || "");
    setRenderConfig(s.renderConfig || { headline: "", cta: "Saiba Mais" });
    setActiveTab("setup");
    toast.success("Rascunho carregado.");
  }, []);

  const promptSummary = basePrompt.replace(/\s+/g, " ").slice(0, 140);

   const showSummary =
     !state.isRunning && state.finishedAt !== null && state.total > 0 && state.batchId !== null;
 
   const objectives = [
     { id: "authority", label: "Autoridade", icon: ShieldCheck, color: "text-amber-400" },
     { id: "sales", label: "Venda", icon: Save, color: "text-emerald-400" },
     { id: "social_proof", label: "Prova Social", icon: History, color: "text-sky-400" },
     { id: "education", label: "Educativo", icon: FileEdit, color: "text-violet-400" },
     { id: "polemic", label: "Polêmica", icon: AlertTriangle, color: "text-rose-400" },
     { id: "lifestyle", label: "Lifestyle", icon: Globe, color: "text-indigo-400" },
   ];
 
   const visualFormats = [
     { id: "tweet", label: "Twitter/X", icon: Twitter },
     { id: "linkedin", label: "LinkedIn", icon: Layout },
     { id: "whatsapp", label: "WhatsApp Print", icon: MessageSquare },
     { id: "card", label: "Card Simples", icon: Smartphone },
     { id: "carousel", label: "Carrossel", icon: Layers },
   ];
  const durationMs =
    state.startedAt && state.finishedAt ? state.finishedAt - state.startedAt : 0;

  return (
    <div className="min-h-full bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-7xl">
        {/* Navigation Tabs */}
        {initialTab === "drafts" && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3.5 text-amber-200/90 shadow-lg shadow-amber-950/20"
          >
            <AlertCircle className="size-4 shrink-0 text-amber-400" />
            <p className="text-xs font-semibold tracking-wide">
              MIGRAÇÃO CONCLUÍDA: Seus rascunhos agora estão centralizados na esteira Acelera IA.
            </p>
          </motion.div>
        )}
        <div className="mb-8 flex border-b border-white/10 overflow-x-auto no-scrollbar">
          {[
            { id: "setup", label: "Gerar Criativo", icon: Sparkles },
            { id: "drafts", label: "Rascunhos Validados", icon: FileEdit },
            { id: "active", label: "Gerando...", icon: Loader2 },
            { id: "review", label: "Publicar Post", icon: Eye },
            { id: "history", label: "Conteúdo Publicado", icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${
                  active 
                    ? "border-amber-500 text-amber-500 bg-amber-500/5" 
                    : "border-transparent text-white/40 hover:text-white/60 hover:bg-white/5"
                }`}
              >
                <Icon className={`size-3.5 ${active && tab.id === 'active' ? 'animate-spin' : ''}`} />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Hero header */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <div
                className={`grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 text-slate-950 shadow-[0_0_24px_-6px_rgba(212,175,55,0.7)] ${
                  state.isRunning ? "acelera-glow-pulse" : ""
                }`}
              >
                <Sparkles className="size-5" />
              </div>
              <h1 className="font-mono text-xl font-black uppercase tracking-[0.18em] text-amber-200">
                Motor Conteúdo
              </h1>
              <span className="rounded-full border border-amber-300/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200">
                Infinda
              </span>
              {isSimpleMode && (
                <span
                  className="flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-100 shadow-[0_0_12px_-4px_rgba(212,175,55,0.5)]"
                  title="Modo Founder Native: 1 imagem por geração via IA Lovable + DeterministicRenderer"
                >
                  <Sparkles className="size-3" />
                  Modo simples · 1 imagem por geração
                </span>
              )}
            </div>
            <p className="text-sm text-white/60">
              {activeTab === 'drafts' && "Rascunhos sobre presença digital — validação antes de criar."}
              {activeTab === 'setup' && (isSimpleMode ? `Modo Simples: 1 imagem por ação (Founder Native). Use 'Gerar nova versão' para variações.` : `Configure a geração de ${count} criativos únicos de presença digital.`)}
              {activeTab === 'active' && "Geração de criativo em tempo real."}
              {activeTab === 'review' && "Revise, aprove e publique seu conteúdo."}
              {activeTab === 'history' && "Histórico de conteúdos gerados com sucesso."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 self-start sm:self-end">
            {activeTab === 'setup' && (
              <ProfileProgressCard compact className="hidden md:flex min-w-[280px]" />
            )}
            {activeTab === 'active' && state.isRunning && (
              <button
                onClick={() => {
                  if (window.confirm("Interromper a geração agora?")) abort();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-red-200 transition hover:bg-red-500/20"
              >
                <Square className="size-3" /> Parar
              </button>
            )}
            {activeTab === 'active' && !state.isRunning && state.total > 0 && (
              <button
                onClick={handleNewBatch}
                className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber-200 transition hover:bg-amber-500/20"
                title={isSimpleMode ? "Gera uma nova versão (1 imagem) do mesmo prompt" : "Inicia novo lote completo"}
              >
                {isSimpleMode ? "+ Gerar nova versão" : "+ Novo lote"}
              </button>
            )}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === "setup" ? (
            <motion.div
              key="setup"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.25 }}
              className="grid gap-4 lg:grid-cols-2"
            >
               <div className="lg:col-span-2 space-y-8">
                 <section>
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-white/60 flex items-center gap-2">
                        <ShieldCheck className="size-4 text-amber-500" />
                        Atalhos rápidos
                      </h2>
                      <span className="text-[10px] uppercase tracking-wider text-white/30">
                        Clique para preencher o motor
                      </span>
                    </div>
                    <QuickTemplateShortcuts
                      selectedId={selectedTemplate?.id ?? null}
                      onUseTemplate={(applied: AppliedTemplate) => {
                        setRenderConfig((prev) => ({ ...prev, headline: applied.headline, cta: applied.cta }));
                        setPain(applied.body);
                        setSelectedTemplate({
                          id: applied.id,
                          slug: applied.template.kind,
                          name: applied.template.name,
                          description: applied.template.hook,
                          format: applied.template.post_type,
                          layout_definition: { hook: applied.template.hook, body: applied.template.caption },
                        } as CreativeTemplate);
                        toast.success("Template aplicado — edite e gere abaixo.");
                        requestAnimationFrame(() => {
                          document.getElementById("motor-conteudo")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        });
                      }}
                    />
                  </section>

                  <div id="motor-conteudo" className="max-w-3xl mx-auto w-full scroll-mt-24 space-y-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-white/60 flex items-center gap-2">
                          <Wand2 className="size-4 text-amber-500" />
                          Motor de Conteúdo
                        </h2>
                      </div>
                      <FastPostCreator 
                        key={selectedTemplate?.id ?? 'blank'}
                        onGenerateImage={(headline: string) => {
                          const newConfig = { ...renderConfig, headline };
                          setRenderConfig(newConfig);
                          handleOpenPreview({ renderConfig: newConfig });
                        }}
                        onGenerateFull={(data: any) => {
                          const newConfig = { headline: data.headline, cta: data.cta };
                          const newPain = data.body;
                          setRenderConfig(newConfig);
                          setPain(newPain);
                          setUseAI(true); // Garante que a geração completa use IA
                          handleConfirmGenerate({ pain: newPain, renderConfig: newConfig });
                        }}
                        onSaveDraft={(data: any) => {
                          setRenderConfig(prev => ({ ...prev, headline: data.headline, cta: data.cta }));
                          setPain(data.body);
                          handleSaveDraft();
                        }}
                        initialData={{
                          headline: renderConfig.headline,
                          body: pain,
                          cta: renderConfig.cta,
                          objective: 'authority'
                        }}
                      />
                    </div>

                    <div className="pt-4 border-t border-white/5">
                      <PromptAutoEditor 
                        value={basePrompt}
                        onChange={setBasePrompt}
                        onRegenerate={handleRegeneratePrompt}
                        productInfo={productInfo}
                      />
                    </div>
                  </div>
                </div>
            </motion.div>
          ) : activeTab === "drafts" ? (
            <motion.div
              key="drafts"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              <RevisaoHumanaBlock initialSelectedId={initialDraftId} />
            </motion.div>
          ) : activeTab === "active" ? (
            <motion.div
              key="active"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.25 }}
              className="space-y-4"
            >
              <ActiveSetupSummary
                referenceImageUrl={referenceImageUrl || ""}
                count={effectiveCount}
                variationsCount={variations.length}
                promptSummary={promptSummary}
                fullPrompt={finalPrompt}
                onBack={() => setActiveTab("setup")}
                batchId={state.batchId}
              />

              <MassGenerationProgress
                total={state.total || effectiveCount}
                done={state.done}
                processing={state.processing}
                queued={state.queued}
                failed={state.failed}
                isRunning={state.isRunning}
                startedAt={state.startedAt}
                onRetryStuck={() => void handleRetryJobs('stuck')}
              />

              {state.errorMessage && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span className="flex-1">{state.errorMessage}</span>
                  {state.errorCode && (
                    <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider">
                      {state.errorCode}
                    </span>
                  )}
                </div>
              )}

              {showSummary && (
                <>
                  <div className="mb-4"><AIUsageCounter /></div>
                  <BatchSummary
                  total={state.total || effectiveCount}
                  done={state.done}
                  failed={state.failed}
                  durationMs={durationMs}
                  onDownloadAll={() => void handleDownloadAll()}
                  onRetryFailed={() => void handleRetryJobs('failed')}
                  onNewBatch={handleNewBatch}
                  hasFailed={state.failed > 0}
                />
                </>
              )}

              <CreativeGrid
                total={state.total || effectiveCount}
                slots={slots}
                onPreviewSlot={(s) => setZoomSlot(s)}
                onRetrySlot={(s) => void handleRetrySlot(s)}
              />

              <BatchEventLog logs={state.logs} isRunning={state.isRunning} />
            </motion.div>
          ) : activeTab === "review" ? (
            <motion.div
              key="review"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              <RevisaoHumanaBlock />
            </motion.div>
          ) : (
            <motion.div
              key="history"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex min-h-[40vh] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-slate-950/40 text-center"
            >
              <History className="mb-4 size-12 text-white/10" />
              <h3 className="text-sm font-bold text-white/60">Histórico de Lotes</h3>
              <p className="mt-1 text-xs text-white/30">Em breve você poderá consultar lotes anteriores aqui.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modais (lazy: só baixam ao abrir) */}
      <Suspense fallback={null}>
        {previewOpen && (
          <PromptPreviewModal
            open={previewOpen}
            setup={setup}
            fullPrompt={finalPrompt}
            onClose={() => setPreviewOpen(false)}
            onConfirm={(overrides) => void handleConfirmGenerate(overrides)}
          />
        )}
        {zoomSlot && (
          <CreativePreviewModal
            slot={zoomSlot}
            prompt={zoomSlot ? slotPrompt(zoomSlot) : ""}
            onClose={() => setZoomSlot(null)}
          />
        )}
      </Suspense>
    </div>
  );
}
