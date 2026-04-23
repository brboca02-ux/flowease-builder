/**
 * Acelera IA — Orquestrador completo do fluxo.
 *
 * Estágios:
 *   "setup"  → Blocos 1 (imagem), 2 (prompt), 3 (produto), 4 (variações)
 *              → Botão "Visualizar prompt" abre PromptPreviewModal
 *              → Confirmação inicia o lote e transiciona para "active"
 *   "active" → ActiveSetupSummary (header compacto) + MassGenerationProgress
 *              + CreativeGrid em tempo real (SSE + fallback realtime)
 *              + CreativePreviewModal ao clicar lupa
 *              + Botão "Voltar ao setup" preserva criativos no estado
 *
 * UX premium:
 *   - Transição AnimatePresence slide+fade entre estágios
 *   - Skeletons com animação acelera-shimmer
 *   - Toasts em erros 429/402/genéricos
 *   - Validação bloqueia geração se setup incompleto
 *   - Header com glow dourado pulsante quando isRunning
 */

import { useCallback, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Eye, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { ReferenceUploader } from "./ReferenceUploader";
import { PromptAutoEditor } from "./PromptAutoEditor";
import { ProductInfoCard } from "./ProductInfoCard";
import { VariationToggles } from "./VariationToggles";
import { PromptPreviewModal } from "./PromptPreviewModal";
import { ActiveSetupSummary } from "./ActiveSetupSummary";
import { MassGenerationProgress } from "./MassGenerationProgress";
import { CreativeGrid } from "./CreativeGrid";
import { CreativePreviewModal } from "./CreativePreviewModal";

import {
  useAceleraBatch,
  type BatchSlotEvent,
  type LayoutSpec,
} from "@/lib/acelera-api";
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
    DEFAULT_BASE_PROMPT,
    "",
    "Foco específico desta campanha:",
    trimmed.slice(0, 600),
    "",
    "Cada criativo deve ressaltar a oferta com clareza emocional, ancorando dor → solução → ação. CTA visível e contrastante.",
  ].join("\n");
}

export function AceleraIAPanel() {
  const [stage, setStage] = useState<Stage>("setup");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [zoomSlot, setZoomSlot] = useState<BatchSlotEvent | null>(null);

  // Setup state
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [productInfo, setProductInfo] = useState("");
  const [basePrompt, setBasePrompt] = useState(DEFAULT_BASE_PROMPT);
  const [variations, setVariations] = useState<string[]>([
    "Fundo azul corporativo",
    "Apresentador sorrindo confiante",
    "Iluminação dramática cinematográfica",
  ]);
  const [count, setCount] = useState(12);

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
    }),
    [referenceImageUrl, basePrompt, productInfo, variations, count],
  );

  const validation = useMemo(() => validateInputs(setup), [setup]);
  const finalPrompt = useMemo(() => buildFinalPromptPreview(setup), [setup]);

  const { state, slots, start, abort, reset } = useAceleraBatch();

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

  // ----------- Handlers -----------

  function handleRegeneratePrompt() {
    if (productInfo.trim().length < 20) {
      toast.error("Descreva a oferta/nicho (mín. 20 caracteres) antes de regenerar.");
      return;
    }
    setBasePrompt(regeneratePromptFromProduct(productInfo));
    toast.success("Prompt regenerado com base na oferta.");
  }

  function handleOpenPreview() {
    if (!validation.ok) {
      const first = validation.errors[0] || "Setup incompleto";
      toast.error(first);
      return;
    }
    setPreviewOpen(true);
  }

  async function handleConfirmGenerate() {
    if (!referenceImageUrl) return;
    setPreviewOpen(false);
    setStage("active");
    try {
      await start({
        referenceImageUrl,
        basePrompt,
        productInfo,
        variations,
        count,
        layoutSpec,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao iniciar geração");
    }
  }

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
    setStage("setup");
  }

  // Toast on backend error code transitions
  useMemo(() => {
    if (state.errorCode === "RATE_LIMIT") {
      toast.error("Limite de IA atingido — aguarde 30s e tente novamente.");
    } else if (state.errorCode === "PAYMENT_REQUIRED") {
      toast.error("Créditos esgotados — adicione créditos na sua workspace.");
    } else if (state.errorMessage && !state.errorCode) {
      toast.error(state.errorMessage);
    }
  }, [state.errorCode, state.errorMessage]);

  const promptSummary = basePrompt.replace(/\s+/g, " ").slice(0, 140);

  return (
    <div className="min-h-full bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-7xl">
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
                Acelera IA
              </h1>
              <span className="rounded-full border border-amber-300/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200">
                Beta
              </span>
            </div>
            <p className="text-sm text-white/60">
              Gere {count} criativos publicitários em lote com identidade visual consistente.
            </p>
          </div>

          {stage === "active" && !state.isRunning && state.total > 0 && (
            <button
              onClick={handleNewBatch}
              className="self-start rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber-200 transition hover:bg-amber-500/20 sm:self-end"
            >
              + Novo lote
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {stage === "setup" ? (
            <motion.div
              key="setup"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.25 }}
              className="grid gap-4 lg:grid-cols-2"
            >
              <div className="space-y-4">
                <ReferenceUploader
                  imageUrl={referenceImageUrl}
                  onChange={setReferenceImageUrl}
                />
                <ProductInfoCard value={productInfo} onChange={setProductInfo} />
              </div>
              <div className="space-y-4">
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
                <button
                  onClick={handleOpenPreview}
                  disabled={!validation.ok}
                  className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 px-6 py-4 font-mono text-sm font-black uppercase tracking-[0.2em] text-slate-950 shadow-[0_0_40px_-8px_rgba(212,175,55,0.7)] transition hover:shadow-[0_0_60px_-4px_rgba(245,200,90,0.9)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
                  <Eye className="size-4" />
                  Visualizar Prompt Final
                </button>
              </div>
            </motion.div>
          ) : (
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
                onBack={handleBackToSetup}
              />

              <MassGenerationProgress
                total={state.total || count}
                done={state.done}
                processing={state.processing}
                queued={state.queued}
                failed={state.failed}
                isRunning={state.isRunning}
              />

              {state.errorMessage && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{state.errorMessage}</span>
                </div>
              )}

              <CreativeGrid
                total={state.total || count}
                slots={slots}
                onPreviewSlot={(s) => setZoomSlot(s)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modais */}
      <PromptPreviewModal
        open={previewOpen}
        setup={setup}
        onClose={() => setPreviewOpen(false)}
        onConfirm={() => void handleConfirmGenerate()}
      />
      <CreativePreviewModal
        slot={zoomSlot}
        prompt={zoomSlot ? slotPrompt(zoomSlot) : ""}
        onClose={() => setZoomSlot(null)}
      />
    </div>
  );
}
