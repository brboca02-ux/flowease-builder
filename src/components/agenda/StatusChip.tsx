import type { PostStatus } from "@/lib/agenda-api";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface StatusMeta {
  emoji: string;
  label: string;
  description: string;
  bg: string;
  fg: string;
  ring: string;
  dot: string;
  glow?: string;
}

export const STATUS_META: Record<PostStatus, StatusMeta> = {
  draft: {
    emoji: "📝",
    label: "Rascunho",
    description: "Em construção. Falta finalizar para agendar.",
    bg: "bg-zinc-100",
    fg: "text-zinc-700",
    ring: "ring-zinc-300",
    dot: "#a1a1aa",
  },
  scheduled: {
    emoji: "📅",
    label: "Agendado",
    description: "Vai ser publicado na hora marcada.",
    bg: "bg-emerald-100",
    fg: "text-emerald-800",
    ring: "ring-emerald-300",
    dot: "#10b981",
  },
  in_transit: {
    emoji: "📤",
    label: "Enviando",
    description: "Despachando agora para o Make.com.",
    bg: "bg-blue-100",
    fg: "text-blue-800",
    ring: "ring-blue-300",
    dot: "#3b82f6",
    glow: "shadow-[0_0_12px_rgba(59,130,246,0.45)] animate-pulse",
  },
  publishing: {
    emoji: "⚡",
    label: "Publicando",
    description: "Enviando agora para o Instagram via Make.com.",
    bg: "bg-sky-100",
    fg: "text-sky-800",
    ring: "ring-sky-300",
    dot: "#0ea5e9",
  },
  sent_to_buffer: {
    emoji: "📤",
    label: "Em fila",
    description: "Recebido pela automação, aguardando publicar.",
    bg: "bg-violet-100",
    fg: "text-violet-800",
    ring: "ring-violet-300",
    dot: "#8b5cf6",
    glow: "shadow-[0_0_12px_rgba(139,92,246,0.45)] animate-pulse",
  },
  awaiting_confirmation: {
    emoji: "⏳",
    label: "Aguardando",
    description: "Automação enviou, esperando confirmação do Instagram.",
    bg: "bg-amber-100",
    fg: "text-amber-800",
    ring: "ring-amber-300",
    dot: "#f59e0b",
  },
  posted: {
    emoji: "✅",
    label: "Publicado",
    description: "Publicado com sucesso no Instagram.",
    bg: "bg-emerald-600",
    fg: "text-white",
    ring: "ring-emerald-500",
    dot: "#059669",
  },
  error: {
    emoji: "⚠️",
    label: "Erro",
    description: "Falha ao publicar. Veja o motivo no detalhe.",
    bg: "bg-red-100",
    fg: "text-red-800",
    ring: "ring-red-300",
    dot: "#ef4444",
  },
  unknown: {
    emoji: "❓",
    label: "Verificando",
    description: "Estado indefinido — checando com Make.com.",
    bg: "bg-orange-100",
    fg: "text-orange-800",
    ring: "ring-orange-300",
    dot: "#fb923c",
  },
};

interface Props {
  status: PostStatus;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
  hint?: string;
}

export function StatusChip({ status, size = "sm", showLabel = true, hint }: Props) {
  const m = STATUS_META[status];
  const sizeClass =
    size === "xs"
      ? "px-1.5 py-0.5 text-[9px] gap-0.5"
      : size === "md"
        ? "px-3 py-1 text-xs gap-1.5"
        : "px-2 py-0.5 text-[10px] gap-1";

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={`inline-flex items-center rounded-full font-semibold ring-1 ${sizeClass} ${m.bg} ${m.fg} ${m.ring} ${m.glow ?? ""}`}
          >
            <span aria-hidden>{m.emoji}</span>
            {showLabel && <span>{m.label}</span>}
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] text-xs">
          <div className="font-semibold">{m.label}</div>
          <div className="mt-1 text-muted-foreground">{hint ?? m.description}</div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function statusDot(status: PostStatus): string {
  return STATUS_META[status].dot;
}
