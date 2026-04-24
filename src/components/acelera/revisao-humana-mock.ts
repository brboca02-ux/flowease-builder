/**
 * Tipos compartilhados do Bloco 5 — Revisão Humana.
 *
 * NÃO há mais dados mockados nem dependência do Bloco 1 (Prompt Base):
 * todos os itens visíveis vêm do store global `useRevisaoHumanaStore`,
 * alimentado por rascunhos reais enviados ao Acelera IA.
 */

export type RevisaoStatus = "gerado" | "em_revisao" | "pronto" | "agendado";
export type RevisaoFormat = "Instagram Feed" | "Stories" | "Reels" | "Carrossel";

export const STATUS_META: Record<
  RevisaoStatus,
  { label: string; dot: string; chip: string; icon: string }
> = {
  gerado: {
    label: "Gerado",
    dot: "bg-violet-400",
    chip: "border-violet-400/40 bg-violet-500/10 text-violet-200",
    icon: "📦",
  },
  em_revisao: {
    label: "Precisa revisão",
    dot: "bg-amber-400",
    chip: "border-amber-400/40 bg-amber-500/10 text-amber-200",
    icon: "⚠",
  },
  pronto: {
    label: "Pronto",
    dot: "bg-emerald-400",
    chip: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
    icon: "✓",
  },
  agendado: {
    label: "Agendado",
    dot: "bg-sky-400",
    chip: "border-sky-400/40 bg-sky-500/10 text-sky-200",
    icon: "🗓",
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
