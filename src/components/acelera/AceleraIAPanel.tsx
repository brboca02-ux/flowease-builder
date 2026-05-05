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
import { Sparkles, Eye, AlertTriangle, Square, History, FileEdit, Loader2, AlertCircle, Save, Trash2, Clock, Wand2, Globe, Lock, ShieldCheck } from "lucide-react";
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
import { BatchSummary } from "./BatchSummary";
import { RevisaoHumanaBlock } from "./RevisaoHumanaBlock";
import { CreativeTemplateLibrary, type CreativeTemplate } from "./CreativeTemplateLibrary";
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

type Stage = "setup" | "active";

const DEFAULT_BASE_PROMPT = `Criar criativos de anúncio para Instagram Feed (1:1) com identidade visual da campanha original. Manter consistência de marca, hierarquia visual e legibilidade da headline. Estilo: profissional, alto impacto, persuasivo. Texto sempre em português do Brasil, nítido, sem lorem ipsum nem watermarks.`;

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
  const [stage, setStage] = useState<Stage>("setup");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [zoomSlot, setZoomSlot] = useState<BatchSlotEvent | null>(null);
  const [useAI, setUseAI] = useState(false); // Novo: Default para motor determinístico
  const [pain, setPain] = useState("");
  const [offer, setOffer] = useState("");
   const [selectedTemplate, setSelectedTemplate] = useState<CreativeTemplate | null>(null);
   const [renderConfig, setRenderConfig] = useState({ headline: "", cta: "Saiba Mais" });
   const [assistedMode, setAssistedMode] = useState(false);
   const [isGenerating, setIsGenerating] = useState(false);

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

  const setup: AceleraSetup = useMemo(
    () => ({
      referenceImageUrl: referenceImageUrl || "",
      basePrompt,
      productInfo,
      variations,
      count,
      pain,
      offer,
      editorial_pillars: contentProfile?.editorial_pillars as string[],
      visual_aesthetic: contentProfile?.visual_aesthetic || undefined,
      persona: contentProfile?.persona || undefined,
    }),
    [referenceImageUrl, basePrompt, productInfo, variations, count, pain, offer, contentProfile],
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

  async function handleOpenPreview() {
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

  const handleConfirmGenerate = useCallback(async () => {
    if (!referenceImageUrl || isGenerating || state.isRunning) {
      if (isGenerating || state.isRunning) {
        console.warn("[AceleraIAPanel] Bloqueio de reentrada: Geração já em curso.");
        toast.info("Uma geração já está em andamento. Aguarde a conclusão.");
      }
      return;
    }
    
    setIsGenerating(true);
    setPreviewOpen(false);
    setStage("active");
    
    try {
      console.log("[AceleraIAPanel] Iniciando lote de criativos...");
      await start({
        referenceImageUrl: referenceImageUrl || "",
        basePrompt,
        productInfo,
        variations,
        count,
        layoutSpec,
        useAI,
        setup: { 
          pain, 
          offer,
          template_id: selectedTemplate?.id,
          render_config: renderConfig,
          is_assisted_mode: assistedMode
        }
      });
    } catch (e) {
      console.error("[AceleraIAPanel] Erro fatal no fluxo de geração:", e);
      toast.error("Erro na Geração", { 
        description: e instanceof Error ? e.message : "Não foi possível iniciar o lote. Tente novamente." 
      });
      setIsGenerating(false);
      setStage("setup");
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
    setStage("setup");
  }

  function handleNewBatch() {
    reset();
    completeAnnouncedRef.current = null;
    lastErrorCodeRef.current = null;
    lastErrorMsgRef.current = null;
    setStage("setup");
  }

  const handleRetrySlot = useCallback(
    async (slot: BatchSlotEvent) => {
      try {
        await regenerateSlot(slot.index);
        toast.success(`Slot #${String(slot.index + 1).padStart(2, "0")} regerado`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Falha ao regerar slot");
      }
    },
    [regenerateSlot],
  );

  const handleRetryAllFailed = useCallback(async () => {
    const failedSlots = slots.filter((s) => s.status === "error" || s.status === "failed");
    if (failedSlots.length === 0) return;
    toast.message(`Reprocessando ${failedSlots.length} slot(s)…`);
    
    try {
      // No novo sistema assíncrono, atualizamos os jobs para pending e chamamos o worker
      const { error } = await (supabase as any)
        .from('creative_jobs')
        .update({ status: 'pending', attempts: 0 })
        .in('id', failedSlots.map(s => (s as any).jobId).filter(Boolean));
      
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
            </div>
            <p className="text-sm text-white/60">
              {activeTab === 'drafts' && "Rascunhos sobre presença digital — validação antes de criar."}
              {activeTab === 'setup' && `Configure a geração de ${count} criativos únicos de presença digital.`}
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
              >
                + Novo lote
              </button>
            )}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === "drafts" ? (
            <motion.div
              key="drafts"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              <RevisaoHumanaBlock initialSelectedId={initialDraftId} />
            </motion.div>
          ) : activeTab === "setup" ? (
            <motion.div
              key="setup"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.25 }}
              className="grid gap-4 lg:grid-cols-2"
            >
              <div className="space-y-4">
                 <div className="space-y-4">
                   <ReferenceUploader
                     imageUrl={referenceImageUrl}
                     onChange={setReferenceImageUrl}
                   />

                   {/* Bloco de Onboarding / Site Import */}
                   {!contentProfile?.site_url && !referenceImageUrl && (
                     <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 animate-in fade-in slide-in-from-top-2">
                       <div className="flex items-center gap-2 mb-3">
                         <div className="p-1.5 rounded-lg bg-amber-500/20">
                           <Globe className="size-4 text-amber-500" />
                         </div>
                         <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200/90">
                           Pular preenchimento manual?
                         </h3>
                       </div>
                       <p className="text-[11px] text-white/50 mb-3 leading-relaxed">
                         Importe dados do seu site para criar um perfil automaticamente.
                       </p>
                        <SiteImportDialog 
                          current={{ 
                            company_name: contentProfile?.company_name || "",
                            niche: contentProfile?.niche || "", 
                            voice: contentProfile?.communication_tone || "", 
                            audience: contentProfile?.target_audience || "",
                            core_offer: contentProfile?.core_offer || ""
                          }}
                          onApplied={(next) => {
                            if (next.company_name) setProductInfo(prev => prev ? `${next.company_name} - ${prev}` : next.company_name!);
                            toast.success("Perfil importado! Os campos foram preenchidos.");
                          }}
                        />
                     </div>
                   )}
                 </div>

                 {/* NOVO: Biblioteca de Templates */}
                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200/80">1. Escolha um Template</h3>
                  <CreativeTemplateLibrary 
                    selectedId={selectedTemplate?.id}
                    onSelect={setSelectedTemplate}
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200/80">2. Estratégia do Motor</h3>
                    <div className="flex items-center gap-2 bg-slate-950/50 p-1 rounded-lg border border-white/5">
                      <button 
                        onClick={() => setUseAI(false)}
                        className={`px-3 py-1 text-[10px] font-bold rounded-md transition ${!useAI ? 'bg-amber-500 text-slate-950' : 'text-white/40 hover:text-white/60'}`}
                      >
                        DETERMINÍSTICO
                      </button>
                      <button 
                        onClick={() => setUseAI(true)}
                        className={`px-3 py-1 text-[10px] font-bold rounded-md transition ${useAI ? 'bg-amber-500 text-slate-950' : 'text-white/40 hover:text-white/60'}`}
                      >
                        IA PREMIUM
                      </button>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] font-bold text-white/40 uppercase mb-1 block">Dor principal (O que dói?)</label>
                      <input 
                        value={pain}
                        onChange={e => setPain(e.target.value)}
                        placeholder="Ex: Nome negativado, falta de clientes..."
                        className="w-full bg-slate-950 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-500/50 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-white/40 uppercase mb-1 block">Oferta (A solução)</label>
                      <input 
                        value={offer}
                        onChange={e => setOffer(e.target.value)}
                        placeholder="Ex: Análise gratuita, Ebook grátis..."
                        className="w-full bg-slate-950 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-500/50 outline-none"
                      />
                    </div>
                  </div>
                </div>
                 <ProductInfoCard 
                   value={productInfo} 
                   onChange={setProductInfo} 
                   isLoading={!productInfo && !!contentProfile?.site_url}
                 />
              </div>
              
              <div className="space-y-4">
                {/* NOVO: Configuração do Template */}
                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200/80">3. Conteúdo do Layout</h3>
                  <TemplateConfigEditor 
                    config={renderConfig}
                    onChange={setRenderConfig}
                  />
                </div>

                <PromptAutoEditor
                  value={basePrompt}
                  onChange={setBasePrompt}
                  onRegenerate={handleRegeneratePrompt}
                  productInfo={productInfo}
                />
                <VariationToggles
                  variations={variations}
                  onChange={setVariations}
                  count={count}
                  onCountChange={setCount}
                />
              </div>

              {/* Bloco 5 — Revisão Humana (UI mock; será conectado depois) */}
              <div className="lg:col-span-2">
                <RevisaoHumanaBlock />
              </div>

              {/* CTA bar */}
              <div className="lg:col-span-2">
                {!validation.ok && (
                  <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <div>
                      <strong className="font-bold">Setup incompleto:</strong>{" "}
                      {validation.errors[0]}
                    </div>
                  </div>
                )}
                 <div className="flex gap-2">
                   <AccessControl mode="disable" className="flex-1">
                     <button
                       onClick={handleSaveDraft}
                       className="w-full flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-6 py-4 font-mono text-sm font-black uppercase tracking-[0.2em] text-white transition hover:bg-white/10 disabled:opacity-50"
                     >
                       <Save className="size-4" />
                       Salvar Rascunho
                     </button>
                   </AccessControl>
                   <AccessControl 
                     mode="disable" 
                     className="flex-[2]"
                     intentType="generate_ia_post"
                     intentPayload={{
                       referenceImageUrl,
                       basePrompt,
                       productInfo,
                       variations,
                       count,
                       pain,
                       offer
                     }}
                   >
                     <button
                       onClick={handleOpenPreview}
                       disabled={!validation.ok || isGenerating || state.isRunning}
                       className="group relative w-full flex items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 px-6 py-4 font-mono text-sm font-black uppercase tracking-[0.2em] text-slate-950 shadow-[0_0_40px_-8px_rgba(212,175,55,0.7)] transition hover:shadow-[0_0_60px_-4px_rgba(245,200,90,0.9)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:shadow-[0_0_40px_-8px_rgba(212,175,55,0.7)]"
                     >
                       <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
                       {isGenerating || state.isRunning ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />}
                       {isGenerating || state.isRunning ? "Gerando..." : "Gerar Criativo Único"}
                     </button>
                   </AccessControl>
                 </div>

                <div className="mt-4 flex items-center justify-between rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 transition hover:border-amber-500/40">
                  <div className="flex items-center gap-3">
                    <div className={`rounded-lg p-2 transition-colors ${assistedMode ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-white/40'}`}>
                      <Wand2 className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-200">Modo Geração Assistida</p>
                      <p className="text-[10px] text-white/40">Revisar headline, hook e legenda antes de concluir.</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => setAssistedMode(!assistedMode)}
                    className={`relative h-6 w-11 rounded-full transition-colors ${assistedMode ? 'bg-amber-500' : 'bg-white/10'}`}
                  >
                    <div className={`absolute top-1 size-4 rounded-full bg-white transition-all ${assistedMode ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : activeTab === "drafts" ? (
            <motion.div
              key="drafts"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {localDrafts.length === 0 ? (
                <div className="col-span-full flex flex-col items-center justify-center py-20 text-center">
                  <FileEdit className="mb-4 size-12 text-white/10" />
                  <h3 className="text-sm font-bold text-white/60">Nenhum rascunho</h3>
                  <p className="mt-1 text-xs text-white/30">Salve seus setups para acessá-los mais tarde.</p>
                </div>
              ) : (
                localDrafts.map((draft) => (
                  <Card key={draft.id} className="relative overflow-hidden border-white/10 bg-slate-900/40 p-5 transition hover:border-amber-500/30">
                    <div className="mb-4 flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-amber-500/10 p-2 text-amber-500">
                          <Clock className="size-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white/80">Rascunho Local</div>
                          <div className="text-[10px] text-white/40">{new Date(draft.created_at).toLocaleString()}</div>
                        </div>
                      </div>
                      <button 
                        onClick={() => removeLocalDraft(draft.id)}
                        className="rounded-lg p-2 text-white/20 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    
                    <p className="mb-6 line-clamp-2 text-xs text-white/60">
                      {draft.setup.productInfo || "Sem descrição do produto"}
                    </p>
                    
                    <button
                      onClick={() => handleLoadDraft(draft)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/10"
                    >
                      <Sparkles className="size-3.5" />
                      Carregar
                    </button>
                  </Card>
                ))
              )}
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
                count={count}
                variationsCount={variations.length}
                promptSummary={promptSummary}
                fullPrompt={finalPrompt}
                onBack={() => setActiveTab("setup")}
              />

              <MassGenerationProgress
                total={state.total || count}
                done={state.done}
                processing={state.processing}
                queued={state.queued}
                failed={state.failed}
                isRunning={state.isRunning}
                startedAt={state.startedAt}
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
                <BatchSummary
                  total={state.total || count}
                  done={state.done}
                  failed={state.failed}
                  durationMs={durationMs}
                  onDownloadAll={() => void handleDownloadAll()}
                  onRetryFailed={() => void handleRetryAllFailed()}
                  onNewBatch={handleNewBatch}
                  hasFailed={state.failed > 0}
                />
              )}

              <CreativeGrid
                total={state.total || count}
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
            onClose={() => setPreviewOpen(false)}
            onConfirm={() => void handleConfirmGenerate()}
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
