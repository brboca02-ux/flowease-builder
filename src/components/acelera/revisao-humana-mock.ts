/**
 * Tipos compartilhados do Bloco 5 — Revisão Humana.
 *
 * NÃO há mais dados mockados nem dependência do Bloco 1 (Prompt Base):
 * todos os itens visíveis vêm do store global `useRevisaoHumanaStore`,
 * alimentado por rascunhos reais enviados ao Acelera IA.
 */

export type RevisaoStatus = "draft" | "ready_for_generation" | "generating" | "review" | "approved" | "scheduled" | "failed";
 export type RevisaoFormat = "Instagram Feed" | "Stories" | "Reels" | "Carrossel" | "Tweet Style" | "Overlay Style" | "Founder Native Style";

export const STATUS_META: Record<
  RevisaoStatus,
  { label: string; dot: string; chip: string; icon: string }
> = {
  draft: {
    label: "Rascunho",
    dot: "bg-slate-400",
    chip: "border-slate-400/40 bg-slate-500/10 text-slate-200",
    icon: "📝",
  },
  ready_for_generation: {
    label: "Pronto para Gerar",
    dot: "bg-blue-400",
    chip: "border-blue-400/40 bg-blue-500/10 text-blue-200",
    icon: "🚀",
  },
  generating: {
    label: "Gerando",
    dot: "bg-amber-400",
    chip: "border-amber-400/40 bg-amber-500/10 text-amber-200",
    icon: "⏳",
  },
  review: {
    label: "Em Revisão",
    dot: "bg-violet-400",
    chip: "border-violet-400/40 bg-violet-500/10 text-violet-200",
    icon: "👁️",
  },
  approved: {
    label: "Aprovado",
    dot: "bg-emerald-400",
    chip: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
    icon: "✓",
  },
  scheduled: {
    label: "Agendado",
    dot: "bg-sky-400",
    chip: "border-sky-400/40 bg-sky-500/10 text-sky-200",
    icon: "🗓",
  },
  failed: {
    label: "Falhou",
    dot: "bg-red-400",
    chip: "border-red-400/40 bg-red-500/10 text-red-200",
    icon: "❌",
  },
};

export function formatRelativeTime(minutes: number): string {
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  return `${days}d`;
}
