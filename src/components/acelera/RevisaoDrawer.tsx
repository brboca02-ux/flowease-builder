/**
 * RevisaoDrawer — drawer de revisão para o Bloco 5.
 *
 * Quando o item vem do store global (`isDynamic=true`), as ações refletem
 * imediatamente no estado compartilhado (approve/reject/updateCopy).
 * Quando é mock estático, o comportamento legado de toast continua,
 * para não quebrar a vitrine atual.
 */

import { useEffect, useState } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import {
  STATUS_META,
  formatRelativeTime,
  type RevisaoItem,
} from "./revisao-humana-mock";
import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";

type Props = {
  item: RevisaoItem | null;
  /** True quando o item está sob controle do store global (não é mock). */
  isDynamic?: boolean;
  onClose: () => void;
};

export function RevisaoDrawer({ item, isDynamic = false, onClose }: Props) {
  const [copyDraft, setCopyDraft] = useState(item?.copy ?? "");
  const [editing, setEditing] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const approve = useRevisaoHumanaStore((s) => s.approve);
  const reject = useRevisaoHumanaStore((s) => s.reject);
  const updateCopy = useRevisaoHumanaStore((s) => s.updateCopy);

  // Reseta o estado interno quando o item muda
  useEffect(() => {
    setCopyDraft(item?.copy ?? "");
    setEditing(false);
    setPromptOpen(false);
    setSubmitting(false);
  }, [item?.id, item?.copy]);

  if (!item) return null;
  const current = item;
  const meta = STATUS_META[current.status];

  function handleEditCopy() {
    setEditing(true);
    toast.info("Modo de edição ativado", {
      description: isDynamic
        ? "Edite a copy abaixo — as alterações são salvas localmente ao aprovar."
        : "Edite a copy abaixo. (mock — não persiste ainda)",
    });
  }

  function handleRegenerate() {
    toast.message("Regerando variação…", {
      description: "Mock: a integração com a IA será conectada ao backend depois.",
    });
    setTimeout(onClose, 700);
  }

  function handleReject() {
    if (submitting) return;
    setSubmitting(true);
    if (isDynamic) {
      reject(current.id);
      toast.error(`"${current.title}" rejeitado`, {
        description: "Removido do Bloco 5 — Revisão Humana.",
      });
    } else {
      toast.error(`"${current.title}" rejeitado`, {
        description: "Mock: o item será descartado quando o backend conectar.",
      });
    }
    setTimeout(onClose, 350);
  }

  function handleApprove() {
    if (submitting) return;
    setSubmitting(true);
    if (isDynamic) {
      // Persiste copy editada antes de aprovar (se mudou).
      if (editing && copyDraft !== current.copy) {
        updateCopy(current.id, copyDraft);
      }
      approve(current.id);
      toast.success(`"${current.title}" aprovado e enviado para agendamento`, {
        description:
          "Movido para a aba 'Prontos para Agendar' dentro do Acelera IA.",
      });
    } else {
      toast.success(`"${current.title}" aprovado e enviado para agendamento`, {
        description:
          "Mock: será enviado para o agendamento dentro do Acelera IA quando conectar ao backend.",
      });
    }
    setTimeout(onClose, 350);
  }

  return (
    <Sheet open={!!current} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto border-l border-violet-500/30 bg-slate-950 p-0 text-white sm:max-w-2xl"
      >
        <div className="space-y-5 p-6">
          <SheetHeader className="space-y-1 text-left">
            <SheetTitle className="flex items-center gap-2 text-base font-bold uppercase tracking-wider text-violet-200">
              <Sparkles className="size-4 text-violet-300" />
              Revisar Criativo
            </SheetTitle>
            <SheetDescription className="text-xs text-white/50">
              Ajuste copy, regere variações ou aprove para agendamento.
            </SheetDescription>
          </SheetHeader>

          {/* Imagem grande */}
          <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
            <img
              src={current.thumbnail}
              alt={current.title}
              className="aspect-square w-full object-cover"
              loading="eager"
            />
          </div>

          {/* Título + chips */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-white">{current.title}</h3>
              <span
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.chip}`}
              >
                <span className={`size-1.5 rounded-full ${meta.dot}`} />
                {meta.label}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge
                variant="outline"
                className="border-white/15 bg-white/5 text-white/70"
              >
                {current.format}
              </Badge>
              <Badge
                variant="outline"
                className="border-violet-400/30 bg-violet-500/10 text-violet-200"
              >
                {current.category}
              </Badge>
              <span className="text-white/40">
                Gerado há {formatRelativeTime(current.generatedMinutesAgo)}
              </span>
            </div>
          </div>

          {/* Alertas */}
          {current.alerts && current.alerts.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200">
                <AlertTriangle className="size-3.5" />
                Alertas ({current.alerts.length})
              </div>
              <ul className="space-y-1 text-xs text-amber-100/90">
                {current.alerts.map((a, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-0.5 text-amber-300">•</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Copy editável */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="revisao-copy"
                className="text-xs font-bold uppercase tracking-wider text-white/70"
              >
                📝 Copy completa
              </label>
              {editing && (
                <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                  Editando
                </span>
              )}
            </div>
            <Textarea
              id="revisao-copy"
              value={copyDraft}
              onChange={(e) => setCopyDraft(e.target.value)}
              readOnly={!editing}
              rows={6}
              className={`border-white/10 bg-slate-900/60 text-sm text-white/90 ${
                editing ? "border-violet-400/40 ring-1 ring-violet-400/20" : ""
              }`}
            />
          </div>

          {/* Prompt usado */}
          <Collapsible open={promptOpen} onOpenChange={setPromptOpen}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-900/40 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white/70 transition hover:border-violet-400/30 hover:text-violet-200"
              >
                <span>⚙️ Prompt usado</span>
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

        {/* Footer fixo */}
        <div className="sticky bottom-0 space-y-2 border-t border-white/10 bg-slate-950/95 p-4 backdrop-blur">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleEditCopy}
              disabled={submitting}
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              <PencilLine className="mr-1.5 size-3.5" /> Editar Copy
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRegenerate}
              disabled={submitting}
              className="border-violet-400/30 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20 hover:text-violet-100"
            >
              <RefreshCw className="mr-1.5 size-3.5" /> Regenerar
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReject}
              disabled={submitting}
              className="border-red-500/30 bg-red-500/10 text-red-200 hover:bg-red-500/20 hover:text-red-100"
            >
              <Trash2 className="mr-1.5 size-3.5" /> Rejeitar
            </Button>
            <Button
              size="sm"
              onClick={handleApprove}
              disabled={submitting}
              className="bg-gradient-to-r from-violet-500 via-violet-600 to-fuchsia-600 font-bold text-white shadow-[0_0_24px_-6px_rgba(167,139,250,0.7)] hover:from-violet-400 hover:via-violet-500 hover:to-fuchsia-500"
            >
              <CheckCircle2 className="mr-1.5 size-3.5" /> Aprovar e Agendar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
