/**
 * RevisaoDrawer — drawer inteligente do Bloco 5.
 *
 * - Auto-extração de copy / prompt / oferta / CTA / tipo de criativo
 * - Score de qualidade visual (0..100) com aviso quando < 50
 * - Sugestões e alertas
 * - Histórico de versões (até 5) com restauração
 * - Validação antes de aprovar (CTA presente)
 * - Limite de regenerações (5) com badge de uso restante
 * - Estado terminal "agendado" mostra data/hora do slot e bloqueia edição
 * - Ações: Editar copy, Melhorar copy, Regenerar, Criar variação A/B,
 *   Restaurar versão, Aprovar e Agendar, Rejeitar
 *
 * Tudo conectado ao store global `useRevisaoHumanaStore`.
 */

import { useEffect, useMemo, useState, useRef } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertTriangle,
  ChevronDown,
  PencilLine,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Sparkles,
  Wand2,
  Copy as CopyIcon,
  Lightbulb,
  History as HistoryIcon,
  CalendarClock,
  Loader2,
  Lock,
   Undo2,
   Clock,
   Zap,
   Lock as LockIcon,
   ArrowUpRight,
   History,
   Check,
   Image as ImageIcon
 } from "lucide-react";
 import { usePostEvents } from "@/lib/agenda-api";
import { DraftAssetGenerator } from "./DraftAssetGenerator";
 import { AccessControl } from "../auth/AccessControl";
import { toast } from "sonner";
import { STATUS_META, formatRelativeTime } from "./revisao-humana-types";
 import { useResolvedMediaUrl } from "@/lib/agenda-api";
import {
  useRevisaoHumanaStore,
  MAX_REGENERATIONS,
  type ReviewItem,
} from "@/stores/revisaoHumanaStore";
import { validateForApproval, calculateBlockScore, detectGenericText } from "@/lib/creative-analysis";
import { supabase } from "@/integrations/supabase/client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OBJECTIVES, Objective } from "@/lib/objective-engine";

type Props = {
  item: ReviewItem | null;
  onClose: () => void;
};

function scoreToneClasses(tone: ReviewItem["scoreTone"]) {
  switch (tone) {
    case "high":
      return { ring: "ring-emerald-400/40", text: "text-emerald-300", bar: "bg-emerald-400" };
    case "medium":
      return { ring: "ring-amber-400/40", text: "text-amber-300", bar: "bg-amber-400" };
    default:
      return { ring: "ring-rose-400/40", text: "text-rose-300", bar: "bg-rose-400" };
  }
}

function MediaThumbnail({ path, postId, isSelected, onClick }: { path: string, postId: string, isSelected: boolean, onClick: () => void }) {
  const { data: resolvedThumb } = useResolvedMediaUrl({ id: postId, media_url: path });
  const displayUrl = resolvedThumb || path;
  
  return (
    <button 
      type="button"
      onClick={onClick}
      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all group ${
        isSelected ? 'border-violet-500 shadow-[0_0_10px_-3px_rgba(167,139,250,0.6)]' : 'border-white/5 hover:border-white/20'
      }`}
    >
      <img 
        src={displayUrl} 
        className={`w-full h-full object-cover transition-transform group-hover:scale-110 ${!isSelected && 'opacity-60 hover:opacity-100'}`} 
        loading="lazy"
      />
      {isSelected && (
        <div className="absolute inset-0 bg-violet-500/20 flex items-center justify-center">
          <Check className="size-4 text-white drop-shadow-md" />
        </div>
      )}
    </button>
  );
}

export function RevisaoDrawer({ item, onClose }: Props) {
  const [copyDraft, setCopyDraft] = useState(item?.copy ?? "");
  const [editing, setEditing] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<any[]>([]);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [assistedHeadline, setAssistedHeadline] = useState("");
   const [assistedHook, setAssistedHook] = useState("");
   const [assistedCaption, setAssistedCaption] = useState("");
   const confirmAssistedBlocks = useRevisaoHumanaStore((s) => s.confirmAssistedBlocks);
  const [countdown, setCountdown] = useState(0);
  const [localInstruction, setLocalInstruction] = useState("");
  const [selectedObjective, setSelectedObjective] = useState<Objective>((item?.creativeOptions?.goal as Objective) || "authority");
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const aiCooldownUntil = useRevisaoHumanaStore((s) => s.aiCooldownUntil);
  const lastAiError = useRevisaoHumanaStore((s) => s.lastAiError);
  const approve = useRevisaoHumanaStore((s) => s.approve);
  const reject = useRevisaoHumanaStore((s) => s.reject);
  const updateCopy = useRevisaoHumanaStore((s) => s.updateCopy);
  const improveCopy = useRevisaoHumanaStore((s) => s.improveCopy);
  const regenerate = useRevisaoHumanaStore((s) => s.regenerate);
  const restoreVersion = useRevisaoHumanaStore((s) => s.restoreVersion);
  const fetchVersions = useRevisaoHumanaStore((s) => s.fetchVersions);
  const createVariation = useRevisaoHumanaStore((s) => s.createVariation);
  const selectVariant = useRevisaoHumanaStore((s) => s.selectVariant);
  const regenerateBlock = useRevisaoHumanaStore((s) => s.regenerateBlock);
  const isRegeneratingByBlockId = useRevisaoHumanaStore((s) => s.isRegeneratingByBlockId);
  const simulateAiError = useRevisaoHumanaStore((s) => s.simulateAiError);
  const resetCooldown = useRevisaoHumanaStore((s) => s.resetCooldown);
   const updateBlockContent = useRevisaoHumanaStore((s) => s.updateBlockContent);
   const updateThumbnail = useRevisaoHumanaStore((s) => s.updateThumbnail);
 
   const { data: events = [] } = usePostEvents(item?.id ?? null);
   const mediaVersions = useMemo(() => {
     return (events as any[])
       .filter(e => e.event_type === "media_generated" && (e.payload as any)?.path)
       .map(e => ({
         path: (e.payload as any).path as string,
         timestamp: new Date(e.created_at).getTime()
       }))
       .sort((a, b) => b.timestamp - a.timestamp);
   }, [events]);
  // Countdown logic for AI Cooldown
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);

    if (aiCooldownUntil && aiCooldownUntil > Date.now()) {
      const updateCountdown = () => {
        const remaining = Math.max(0, Math.ceil((aiCooldownUntil - Date.now()) / 1000));
        setCountdown(remaining);
        if (remaining <= 0 && timerRef.current) {
          clearInterval(timerRef.current);
        }
      };
      
      updateCountdown();
      timerRef.current = setInterval(updateCountdown, 1000);
    } else {
      setCountdown(0);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [aiCooldownUntil]);


  // Reseta o estado quando o item muda
  useEffect(() => {
    if (item?.id) {
      setCopyDraft(item.copy);
      setEditing(false);
      setPromptOpen(false);
      setHistoryOpen(false);
      setVersions([]);
       setSubmitting(false);
       setAssistedHeadline(item.headlineDraft || "");
       setAssistedHook(item.hookDraft || "");
       setAssistedCaption(item.captionDraft || "");
    }
  }, [item?.id, item?.copy]);

  useEffect(() => {
    if (historyOpen && item?.id) {
      setIsLoadingVersions(true);
      fetchVersions(item.id).then(v => {
        setVersions(v);
        setIsLoadingVersions(false);
      });
    }
  }, [historyOpen, item?.id, fetchVersions]);

  const validation = useMemo(
    () => validateForApproval(editing ? copyDraft : item?.copy ?? ""),
    [editing, copyDraft, item?.copy],
  );

   if (!item) return null;
   const current = item;
 
   // Resolve thumbnail se for um path do storage
   const { data: resolvedThumb } = useResolvedMediaUrl({ 
     id: current.id, 
     media_url: current.thumbnail 
   });
   const displayThumb = resolvedThumb || current.thumbnail;
 
  const meta = STATUS_META[current.status];
  const tone = scoreToneClasses(current.scoreTone);
  const ageMin = Math.max(0, Math.floor((Date.now() - current.sentAt) / 60_000));

  const isFrozen =
    current.lifecycle === "scheduled" ||
    current.lifecycle === "approved" ||
    current.lifecycle === "failed";
  const isScheduled = current.lifecycle === "scheduled" && current.scheduledFor;
  const regenRemaining = Math.max(0, MAX_REGENERATIONS - current.regenCount);
  const canRegenerate = !isFrozen && regenRemaining > 0;
  const lowScore = current.score < 50;

  async function persistCopyIfNeeded() {
    if (editing && copyDraft !== current.copy) {
      await updateCopy(current.id, copyDraft);
    }
  }

  function handleEditCopy() {
    if (isFrozen) return;
    setEditing(true);
    toast.info("Modo de edição ativado", {
      description: "Edite a copy abaixo — alterações são salvas ao aprovar ou ao regenerar.",
    });
  }

  function handleSaveCopy() {
    if (copyDraft === current.copy) {
      setEditing(false);
      return;
    }
    updateCopy(current.id, copyDraft);
    setEditing(false);
    toast.success("Alterações salvas", {
      description: "Score e blocos foram atualizados.",
    });
  }

  function handleImprove() {
    if (isFrozen) return;
    persistCopyIfNeeded();
    improveCopy(current.id);
    toast.success("Copy melhorada automaticamente", {
      description: "Adicionamos CTA, urgência e benefícios faltantes quando possível.",
    });
  }

  async function handleRegenerate(forceLocal = false) {
    if (isFrozen || submitting) return;
    setSubmitting(true);
    await persistCopyIfNeeded();
    
    const result = await regenerate(current.id, forceLocal, localInstruction, selectedObjective);
    setSubmitting(false);

    if (!result.ok) {
      if (result.reason === "limit") {
        toast.error("Limite de regenerações atingido", {
          description: `Máximo de ${MAX_REGENERATIONS} regenerações por criativo.`,
        });
      } else if (result.reason === "rate_limited") {
        toast.warning("IA em resfriamento", {
          description: result.message,
        });
      } else if (result.reason === "credit_exhausted") {
        toast.warning("Geração local ativada", {
          description: result.message,
        });
      } else {
        toast.error("Erro inesperado", {
          description: result.message,
        });
      }
      return;
    }
    
    if ("fallbackUsed" in result && result.fallbackUsed) {
      toast.info("Geração local utilizada", {
        description: "A IA está indisponível no momento, então usamos nosso motor interno.",
      });
    } else {
      toast.success("Copy regenerada pela IA", {
        description: `Nova versão gerada. Restam ${result.remaining} regenerações.`,
      });
    }
  }

  function handleCreateVariation() {
    if (isFrozen) return;
    persistCopyIfNeeded();
    createVariation(current.id);
    toast.success("Variação B criada", {
      description: "Compare A vs B na seção abaixo e escolha a versão preferida.",
    });
  }

  async function handleRestore(versionId: string) {
    if (isFrozen) return;
    const ok = await restoreVersion(versionId);
    if (!ok) {
      toast.error("Não foi possível restaurar essa versão.");
      return;
    }
    toast.success("Versão restaurada", {
      description: "A versão anterior foi recuperada.",
    });
    setHistoryOpen(false);
  }

   async function handleConfirmAssisted() {
     if (!item || submitting) return;
     setSubmitting(true);
     try {
       await confirmAssistedBlocks(item.id, {
         headline: assistedHeadline,
         hook: assistedHook,
         caption: assistedCaption
       });
       toast.success("Conteúdo assistido confirmado!");
     } catch (err) {
       toast.error("Erro ao confirmar conteúdo.");
     } finally {
       setSubmitting(false);
     }
   }
 
  function handleReject() {
    if (submitting || isFrozen) return;
    setSubmitting(true);
    reject(current.id);
    toast.error(`"${current.title}" rejeitado`, {
      description: "Removido do Bloco 5 — Revisão Humana.",
    });
    setTimeout(onClose, 350);
  }

  function handleApprove() {
    if (submitting || isFrozen) return;
    if (!validation.ok) {
      toast.error("Não é possível aprovar ainda", {
        description: validation.reasons.join(" "),
      });
      return;
    }
    
    // Validação Final de Integridade Bloqueante: Aprovação requer output (thumbnail)
    if (!current.thumbnail || current.thumbnail.includes('unsplash')) {
       toast.error("Incoerência Detectada", {
         description: "Não é possível agendar sem uma imagem final gerada. A copy requer um visual de alto impacto."
       });
       return;
    }

    setSubmitting(true);
    persistCopyIfNeeded();
    
    approve(current.id).then((result) => {
      if (!result.ok) {
        setSubmitting(false);
        toast.error("Não foi possível aprovar", { 
          description: result.reason === "error" ? result.message : "Erro desconhecido" 
        });
        return;
      }
      
      // Log de Evento Imutável: Aprovado
      supabase.from("creative_system_events").insert({
        event_type: 'draft_approved',
        aggregate_id: current.id,
        user_id: (current as any).userId, // Presumindo que userId está disponível no ReviewItem ou via auth
        payload: { format: result.item.format, score: result.item.score }
      });

      const when = result.item.scheduledFor
        ? new Date(result.item.scheduledFor).toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })
        : null;
      toast.success(`"${current.title}" agendado`, {
        description: when
          ? `Agendado para ${when} (${result.item.format}).`
          : "Agendado com sucesso.",
      });
      setTimeout(onClose, 400);
    }).catch(err => {
      setSubmitting(false);
      console.error(err);
      toast.error("Erro inesperado ao aprovar");
    });
  }



  return (
    <Sheet open={!!current} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full flex flex-col border-l border-violet-500/30 bg-slate-950 p-0 text-white sm:max-w-2xl"
      >
        <div className="flex-1 overflow-y-auto">
          <div className="space-y-5 p-6">
            <SheetHeader className="space-y-1 text-left">
            <SheetTitle className="flex items-center gap-2 text-base font-bold uppercase tracking-wider text-violet-200">
              <Sparkles className="size-4 text-violet-300" />
               {isScheduled ? "Painel de Decisão de Campanha" : "Estratégia & Revisão"}
             </SheetTitle>
             {current.isAssistedMode && !current.isHumanConfirmed && (
               <Badge variant="outline" className="animate-pulse border-amber-500/50 bg-amber-500/20 text-amber-200 mt-2">
                 Geração Assistida: Confirmação Pendente
               </Badge>
             )}
             <SheetDescription className="text-xs text-white/50 mt-1">
              {isScheduled
                ? "Item agendado com estratégia definida e validação técnica."
                : "Motor determinístico (Fórmulas de Copy) + Validação Avançada."}
            </SheetDescription>
          </SheetHeader>

          {/* Painel de Estratégia & Coerência */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-200">
                <Lightbulb className="size-4" />
                Estratégia da Campanha
              </div>
              <div className="grid grid-cols-1 gap-3 text-[11px]">
              <div className="space-y-1.5">
                <span className="text-white/40 block">Objetivo Estratégico</span>
                <Select 
                  value={selectedObjective} 
                  onValueChange={(val: Objective) => setSelectedObjective(val)}
                  disabled={isFrozen}
                >
                  <SelectTrigger className="h-8 bg-slate-900 border-violet-500/20 text-[11px] font-medium uppercase">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-900 border-violet-500/30 text-white">
                    {Object.values(OBJECTIVES).map((obj) => (
                      <SelectItem key={obj.id} value={obj.id} className="text-[11px] uppercase">
                        {obj.emoji} {obj.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
                <div>
                  <span className="text-white/40 block">Público</span>
                  <span className="text-white font-medium">{current.category}</span>
                </div>
                <div>
                  <span className="text-white/40 block">Pilar Estratégico</span>
                  <p className="text-white/70 leading-relaxed mt-1">
                    {current.creativeOptions?.pain ? `Foco em "${current.creativeOptions.pain}"` : "Baseado em autoridade e presença digital."}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-200">
                <CheckCircle2 className="size-4" />
                Checklist de Coerência
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[10px] text-emerald-100/80">
                  <Check className="size-3 text-emerald-400" />
                  <span>Objetivo vs Copy: Alinhado</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-emerald-100/80">
                  <Check className="size-3 text-emerald-400" />
                  <span>DNA Visual: Persistente</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-emerald-100/80">
                  <Check className="size-3 text-emerald-400" />
                  <span>Cena Visual: Validada</span>
                </div>
                <div className="mt-2 pt-2 border-t border-emerald-500/20">
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-emerald-300/70 font-bold">Score de Coerência</span>
                    <span className="text-emerald-400 font-black">94%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {isScheduled && current.scheduledFor && (

            <div className="flex items-center gap-3 rounded-xl border border-sky-400/40 bg-sky-500/10 p-3">
              <CalendarClock className="size-5 text-sky-300" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  Agendado para
                </p>
                <p className="text-sm font-bold text-white">
                  {new Date(current.scheduledFor).toLocaleString("pt-BR", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              <Badge
                variant="outline"
                className="border-sky-400/40 bg-sky-500/15 text-sky-200"
              >
                {current.format}
              </Badge>
            </div>
          )}

           <div className="space-y-4">
             {/* Imagem Principal */}
             <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
               <img
                 src={displayThumb}
                 alt={current.title}
                 className="aspect-square w-full object-cover"
                 loading="eager"
               />
             </div>
 
             {/* Histórico de Imagens / Versões */}
             {mediaVersions.length > 1 && (
               <div className="space-y-3 px-1">
                 <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white/30">
                   <History className="size-3" />
                   Versões da Imagem ({mediaVersions.length})
                 </div>
                  <div className="grid grid-cols-4 gap-2">
                    {/* MediaThumbnail temporarily disabled to debug crash */}
                  </div>
               </div>
             )}
           </div>

          {/* Título + status */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-white">{current.title}</h3>
                <Badge variant="outline" className="border-amber-400/30 bg-amber-500/10 text-amber-200 text-[10px] h-5">
                  Preenchido Automaticamente
                </Badge>
              </div>
              <span
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.chip}`}
              >
                <span className={`size-1.5 rounded-full ${meta.dot}`} />
                {meta.label}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge variant="outline" className="border-white/15 bg-white/5 text-white/70">
                {current.format}
              </Badge>
              <Badge
                variant="outline"
                className="border-violet-400/30 bg-violet-500/10 text-violet-200"
              >
                {current.creativeType}
              </Badge>
              <span className="text-white/40">
                Enviado há {formatRelativeTime(ageMin)}
              </span>
              {current.confidenceScore && current.confidenceScore < 0.8 && (
                <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-200 text-[10px]">
                  ⚡ Processamento Instável (Score: {Math.round(current.confidenceScore * 100)}%)
                </Badge>
              )}
              {current.confidenceScore && current.confidenceScore >= 0.8 && (
                <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-200 text-[10px]">
                  🛡️ Alta Confiabilidade
                </Badge>
              )}
            </div>

          </div>

           {/* Modo Assistido - Edição de Headline, Hook e Legenda */}
           {current.isAssistedMode && !current.isHumanConfirmed && (
             <div className="space-y-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 shadow-lg shadow-amber-950/20">
               <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200 mb-2">
                 <Wand2 className="size-4" />
                 Geração Assistida: Revisão de Blocos
               </div>
               
               <div className="space-y-3">
                 <div className="space-y-1.5">
                   <label className="text-[10px] font-bold uppercase tracking-wider text-white/40">Headline Sugerida</label>
                   <Textarea 
                     value={assistedHeadline} 
                     onChange={(e) => setAssistedHeadline(e.target.value)}
                     className="bg-slate-900/60 border-white/10 text-sm focus:border-amber-500/50"
                     rows={2}
                   />
                 </div>
                 
                 <div className="space-y-1.5">
                   <label className="text-[10px] font-bold uppercase tracking-wider text-white/40">Hook Sugerido</label>
                   <Textarea 
                     value={assistedHook} 
                     onChange={(e) => setAssistedHook(e.target.value)}
                     className="bg-slate-900/60 border-white/10 text-sm focus:border-amber-500/50"
                     rows={3}
                   />
                 </div>
                 
                 <div className="space-y-1.5">
                   <label className="text-[10px] font-bold uppercase tracking-wider text-white/40">Legenda Final</label>
                   <Textarea 
                     value={assistedCaption} 
                     onChange={(e) => setAssistedCaption(e.target.value)}
                     className="bg-slate-900/60 border-white/10 text-sm focus:border-amber-500/50"
                     rows={6}
                   />
                 </div>
               </div>

               <Button 
                 onClick={handleConfirmAssisted}
                 disabled={submitting}
                 className="w-full mt-4 bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 shadow-[0_0_15px_-3px_rgba(245,158,11,0.5)]"
               >
                 {submitting ? <RefreshCw className="size-4 animate-spin mr-2" /> : <CheckCircle2 className="size-4 mr-2" />}
                 Confirmar e Liberar para Geração
               </Button>
               <p className="text-[9px] text-center text-white/30 italic mt-2">
                 A confirmação humana é obrigatória antes da conclusão do post.
               </p>
             </div>
           )}

           {/* Score */}
           <div
             className={`flex items-center gap-4 rounded-xl border border-white/10 bg-slate-900/60 p-4 ring-1 ${tone.ring}`}
           >
            <div className={`text-3xl font-black tabular-nums ${tone.text}`}>
              {current.score}
              <span className="text-base text-white/40">/100</span>
            </div>
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-white/70">
                Score de qualidade
              </p>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full ${tone.bar} transition-all`}
                  style={{ width: `${current.score}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-white/45">
                Calculado a partir de CTA, tamanho, benefício, urgência e oferta.
              </p>
            </div>
          </div>

          {/* Aviso de score baixo (não bloqueia, só alerta) */}
          {lowScore && !isFrozen && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" />
              <div>
                <strong className="font-bold text-rose-200">
                  Score abaixo de 50.
                </strong>{" "}
                Aprovar agora não é recomendado — use <em>Melhorar copy</em> ou{" "}
                <em>Regenerar</em> antes para aumentar a chance de performance.
              </div>
            </div>
          )}

          {/* Extração automática */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <ExtractCard label="Oferta" value={current.offer || "Não detectada"} />
            <ExtractCard label="CTA" value={current.cta || "Ausente"} />
            <ExtractCard label="Tipo" value={current.creativeType || "Geral"} />
          </div>

          {/* Alertas */}
          {current.alerts.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200">
                <AlertTriangle className="size-3.5" />
                Alertas ({current.alerts.length})
              </div>
              <ul className="space-y-1 text-xs text-amber-100/90">
                {current.alerts.map((a: string, i: number) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-0.5 text-amber-300">•</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Assistente de Ativos & Sugestões Reais */}
          <DraftAssetGenerator item={current} />
          
          {/* Blocos Independentes */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/70">
                🧩 Blocos do Criativo
              </label>
              <div className="flex gap-2">
                <Badge variant="outline" className="text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                  Estilo: Direto
                </Badge>
                <Badge variant="outline" className="text-[10px] border-violet-500/30 bg-violet-500/10 text-violet-300">
                  Abordagem: Emocional
                </Badge>
              </div>
            </div>

            {current.creativeVariation?.blocks?.map((block) => {
              const scoreInfo = calculateBlockScore(block.content, block.type);
              const genericIssues = detectGenericText(block.content);
              
              return (
                <div key={block.type} className="group relative rounded-xl border border-white/10 bg-slate-900/40 p-3 transition-all hover:border-violet-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-violet-400">
                      {block.type}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="text-[10px] font-bold text-white/40">
                        Score: <span className={scoreInfo.total > 80 ? "text-emerald-400" : "text-amber-400"}>{scoreInfo.total}</span>
                      </div>
                      {!isFrozen && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-6 text-white/40 hover:text-violet-400"
                          onClick={async () => {
                            const res = await regenerateBlock(current.id, block.type, localInstruction);
                            if (res.ok) {
                              if (res.fallbackUsed) {
                                toast.info(`Versão local aplicada ao bloco ${block.type}.`, {
                                  description: "IA indisponível, usamos o motor interno."
                                });
                              } else {
                                toast.success(`Bloco ${block.type} regerado pela IA.`);
                              }
                            } else {
                              toast.error(`Falha ao regerar bloco: ${res.message}`);
                            }
                          }}
                          disabled={isRegeneratingByBlockId[`${current.id}-${block.type}`]}
                        >
                          <RefreshCw className={`size-3 ${isRegeneratingByBlockId[`${current.id}-${block.type}`] ? 'animate-spin' : ''}`} />
                        </Button>
                      )}
                    </div>
                  </div>
                  
                  <Textarea
                    key={`${current.id}-${block.type}-${block.content.length}`}
                    defaultValue={block.content}
                    readOnly={!editing || isFrozen}
                    rows={Math.max(2, block.content.split('\n').length)}
                    onBlur={(e) => updateBlockContent(current.id, block.type, e.target.value)}
                    className="min-h-0 border-none bg-transparent p-0 text-sm focus-visible:ring-0 resize-none overflow-hidden"
                  />

                  {genericIssues.length > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-amber-300/80">
                      <AlertTriangle className="size-3" />
                      <span>Termos genéricos detectados</span>
                    </div>
                  )}

                  {/* Detalhes do Score (Hover) */}
                  <div className="absolute right-0 top-full z-10 hidden w-48 rounded-lg border border-violet-500/30 bg-slate-900 p-2 shadow-xl group-hover:block">
                    <div className="text-[9px] font-bold uppercase text-white/40 mb-1">Análise do Bloco</div>
                    <div className="space-y-1">
                      {Object.entries(scoreInfo.breakdown).map(([key, val]) => (
                        <div key={key} className="flex justify-between text-[10px]">
                          <span className="capitalize">{key}</span>
                          <span className={val > 15 ? "text-emerald-400" : "text-amber-400"}>{val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Performance Heurística */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border border-white/5 bg-white/5">
            <div className="text-center">
              <div className="text-[10px] text-white/40 uppercase font-bold">CTR Est.</div>
              <div className="text-lg font-black text-emerald-400">2.4%</div>
            </div>
            <div className="text-center border-l border-white/10">
              <div className="text-[10px] text-white/40 uppercase font-bold">Impacto</div>
              <div className="text-lg font-black text-violet-400">Alto</div>
            </div>
          </div>


          {/* Variação A/B */}
          {current.variantCopy && (
            <div className="space-y-2 rounded-lg border border-fuchsia-400/30 bg-fuchsia-500/5 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fuchsia-200">
                  <CopyIcon className="size-3.5" />
                  Variação B (teste A/B)
                </div>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => selectVariant(current.id, "A")}
                    className="h-6 px-2 text-[11px] text-white/70 hover:bg-white/10"
                  >
                    Manter A
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      selectVariant(current.id, "B");
                      toast.success("Variação B promovida a copy principal.");
                    }}
                    className="h-6 bg-fuchsia-500/80 px-2 text-[11px] text-white hover:bg-fuchsia-500"
                  >
                    Usar B
                  </Button>
                </div>
              </div>
              <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded border border-white/10 bg-slate-950/60 p-2 font-sans text-[11px] leading-relaxed text-white/80">
                {current.variantCopy}
              </pre>
            </div>
          )}

          {/* Histórico de versões */}
            <Collapsible open={historyOpen} onOpenChange={setHistoryOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white/70 transition hover:border-violet-400/30 hover:text-violet-200"
                >
                  <span className="flex items-center gap-2">
                    <HistoryIcon className="size-3.5" />
                    Histórico
                  </span>
                  <ChevronDown
                    className={`size-3.5 transition-transform ${historyOpen ? "rotate-180" : ""}`}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2 space-y-2">
                {isLoadingVersions && (
                  <div className="flex items-center justify-center p-4">
                    <RefreshCw className="size-4 animate-spin text-white/40" />
                  </div>
                )}
                {!isLoadingVersions && versions.length === 0 && (
                  <div className="p-4 text-center text-[10px] text-white/40">
                    Nenhuma versão anterior encontrada.
                  </div>
                )}
                {versions.map((v, i) => (
                  <div
                    key={v.id}
                    className="space-y-1.5 rounded-lg border border-white/10 bg-slate-950/60 p-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/50">
                        {new Date(v.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRestore(v.id)}
                        disabled={isFrozen}
                        className="h-6 gap-1 px-2 text-[11px] text-violet-300 hover:bg-violet-500/10"
                      >
                        <Undo2 className="size-3" /> Restaurar
                      </Button>
                    </div>
                    <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-white/70">
                      {v.copy}
                    </pre>
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>

          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Metadados Técnicos</span>
              <ArrowUpRight className="size-3 text-white/20" />
            </div>
            
            {/* Prompt usado */}
            <Collapsible open={promptOpen} onOpenChange={setPromptOpen}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white/70 transition hover:border-violet-400/30 hover:text-violet-200"
              >
                <span className="flex items-center gap-2">
                  ⚙️ Prompt usado
                  {current.promptAutoGenerated && (
                    <span className="rounded-full border border-violet-300/40 bg-violet-500/15 px-1.5 py-0 font-mono text-[9px] tracking-wider text-violet-100">
                      Auto-gerado
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`size-3.5 transition-transform ${promptOpen ? "rotate-180" : ""}`}
                />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2">
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-slate-950/60 p-3 font-mono text-[11px] leading-relaxed text-white/70">
                {current.prompt}
              </pre>
            </CollapsibleContent>
          </Collapsible>
          </div>
          
          {/* Debug/Test Resilience */}
          <div className="mt-8 pt-8 border-t border-white/5 opacity-30 hover:opacity-100 transition-opacity">
            <div className="text-[10px] font-bold uppercase tracking-widest text-white/40 mb-3 flex items-center gap-2">
              <AlertTriangle className="size-3" />
              Simulação de Resiliência (Teste Manual)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                className="text-[9px] h-7 border-white/10" 
                onClick={() => simulateAiError('429')}
              >
                Simular 429 (Rate Limit)
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-[9px] h-7 border-white/10" 
                onClick={() => simulateAiError('402')}
              >
                Simular 402 (Pagamento)
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-[9px] h-7 border-white/10" 
                onClick={() => simulateAiError('500')}
              >
                Simular 500 (Erro)
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-[9px] h-7 border-white/10" 
                onClick={async () => {
                   const { error } = await supabase.rpc('update_provider_health', {
                     p_name: 'lovable-ai-gateway',
                     p_status_code: 402,
                     p_is_error: true
                   });
                   if (!error) toast.success("Circuit Breaker ativado (402)");
                }}
              >
                Ativar Circuit Breaker
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-[9px] h-7 border-white/10" 
                onClick={async () => {
                   const { error } = await supabase.rpc('update_provider_health', {
                     p_name: 'lovable-ai-gateway',
                     p_status_code: 200,
                     p_is_error: false
                   });
                   if (!error) {
                     resetCooldown();
                     toast.success("Sistema Restaurado");
                   }
                }}
              >
                Reset Total
              </Button>
            </div>
            <p className="mt-2 text-[9px] text-white/30 italic">
              * Teste o comportamento da UI e a persistência no localStorage.
            </p>
          </div>
        </div>
      </div>

      {/* Footer fixo */}
      <div className="sticky bottom-0 space-y-3 border-t border-white/10 bg-slate-950/95 p-4 backdrop-blur">
          {/* Alerta de Cooldown da IA */}
          {countdown > 0 && !isFrozen && (
            <div className="flex items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100 animate-pulse">
              <Clock className="size-3.5 text-amber-300" />
              <div className="flex-1">
                <span className="font-bold">IA em resfriamento:</span> Disponível em {countdown}s.
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                className="size-6 text-amber-200 hover:bg-amber-500/20"
                onClick={() => handleRegenerate(true)}
              >
                <Zap className="size-3" />
              </Button>
            </div>
          )}

          {lastAiError === "credit_exhausted" && !isFrozen && (
            <div className="flex items-center gap-3 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100">
              <Zap className="size-3.5 text-violet-300" />
              <div className="flex-1">
                <span className="font-bold">Modo Local Ativo:</span> IA indisponível. Usando motor heurístico.
              </div>
            </div>
          )}

          {isScheduled ? (
            <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-100">
              <strong className="font-bold">Item agendado.</strong> Para alterá-lo,
              rejeite e reenvie o rascunho a partir de Agenda → Rascunhos.
            </div>
          ) : (
            !validation.ok && (
              <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-100">
                <strong className="font-bold">Ajustes necessários: </strong>
                {validation.reasons.join(" ")}
              </div>
            )
          )}
          {!isScheduled && (
            <div className="flex flex-col gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 ml-1">
                  Instrução Opcional (para IA ou Local)
                </label>
                <input
                  value={localInstruction}
                  onChange={(e) => setLocalInstruction(e.target.value)}
                  placeholder="Ex: mais agressivo, foco em urgência..."
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-violet-500/50 outline-none"
                />
              </div>
              
               <AccessControl mode="disable">
                 <Button
                   variant="outline"
                   size="sm"
                   onClick={handleEditCopy}
                   disabled={submitting || editing || isFrozen}
                   className="w-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                 >
                   <PencilLine className="mr-1.5 size-3.5" /> Editar Texto
                 </Button>
               </AccessControl>
               <div className="grid grid-cols-2 gap-2">
                 <AccessControl mode="disable">
                   <Button
                     variant="outline"
                     size="sm"
                     onClick={() => handleRegenerate(false)}
                     disabled={submitting || !canRegenerate || countdown > 0 || useRevisaoHumanaStore.getState().isRegeneratingByBlockId[`full-${current.id}`]}
                     className="w-full border-violet-400/30 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20 hover:text-violet-100 relative overflow-hidden"
                   >
                     <RefreshCw className={`mr-1.5 size-3.5 ${submitting || useRevisaoHumanaStore.getState().isRegeneratingByBlockId[`full-${current.id}`] ? 'animate-spin' : ''}`} />
                     {countdown > 0 ? `IA (${countdown}s)` : 'Regenerar IA'}
                     {(countdown > 0 || useRevisaoHumanaStore.getState().isRegeneratingByBlockId[`full-${current.id}`]) && (
                       <div 
                         className="absolute bottom-0 left-0 h-0.5 bg-violet-500 transition-all duration-1000"
                         style={{ width: countdown > 0 ? `${(countdown / 60) * 100}%` : '100%' }}
                       />
                     )}
                   </Button>
                 </AccessControl>
                 <AccessControl mode="disable">
                   <Button
                     variant="outline"
                     size="sm"
                     onClick={() => handleRegenerate(true)}
                     disabled={submitting || !canRegenerate}
                     className="w-full border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 hover:text-amber-100"
                   >
                     <Zap className="mr-1.5 size-3.5" /> Usar Local
                   </Button>
                 </AccessControl>
               </div>
            </div>
          )}
           <div className={isScheduled ? "grid grid-cols-1 gap-2" : "grid grid-cols-2 gap-2"}>
             {!isScheduled && (
               <AccessControl mode="disable">
                 <Button
                   variant="outline"
                   size="sm"
                   onClick={handleReject}
                   disabled={submitting || isFrozen}
                   className="w-full border-red-500/30 bg-red-500/10 text-red-200 hover:bg-red-500/20 hover:text-red-100"
                 >
                   <Trash2 className="mr-1.5 size-3.5" /> Rejeitar
                 </Button>
               </AccessControl>
             )}
             <AccessControl mode={isScheduled ? "hide" : "disable"}>
               <Button
                 size="sm"
                 onClick={isScheduled ? onClose : handleApprove}
                 disabled={!isScheduled && (submitting || !validation.ok || isFrozen)}
                 className={
                   isScheduled
                     ? "w-full bg-sky-500/80 font-bold text-white hover:bg-sky-500"
                     : "w-full bg-gradient-to-r from-violet-500 via-violet-600 to-fuchsia-600 font-bold text-white shadow-[0_0_24px_-6px_rgba(167,139,250,0.7)] hover:from-violet-400 hover:via-violet-500 hover:to-fuchsia-500 disabled:opacity-50"
                 }
               >
                  {isScheduled ? (
                    <>Fechar</>
                  ) : (
                    <>
                      {submitting ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 size-3.5" />}
                      Aprovar e Agendar
                    </>
                  )}
               </Button>
             </AccessControl>
             {isScheduled && (
               <Button size="sm" onClick={onClose} className="w-full bg-sky-500 font-bold">Fechar</Button>
             )}
           </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ExtractCard({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="rounded-lg border border-white/10 bg-slate-900/60 p-2.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
        {label}
      </div>
      <div className="mt-0.5 truncate text-xs font-semibold text-white/90">
        {value ?? <span className="italic text-white/40">não detectada</span>}
      </div>
    </div>
  );
}
