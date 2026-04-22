import type { PostStatus } from "@/lib/agenda-api";

const MAP: Record<PostStatus, { label: string; className: string }> = {
  draft: { label: "Rascunho", className: "bg-muted text-muted-foreground" },
  scheduled: { label: "Agendado", className: "bg-emerald-500/15 text-emerald-700" },
  in_transit: { label: "Enviando", className: "bg-blue-500/15 text-blue-700 animate-pulse" },
  publishing: { label: "Publicando", className: "bg-blue-500/15 text-blue-700 animate-pulse" },
  sent_to_buffer: { label: "No ar em instantes", className: "bg-purple-500/15 text-purple-700" },
  awaiting_confirmation: { label: "Aguardando IG", className: "bg-amber-500/15 text-amber-700" },
  posted: { label: "Publicado", className: "bg-emerald-600 text-white" },
  error: { label: "Erro", className: "bg-destructive/15 text-destructive" },
  unknown: { label: "Desconhecido", className: "bg-orange-500/15 text-orange-700" },
};

export function PostStatusBadge({ status }: { status: PostStatus }) {
  const m = MAP[status];
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${m.className}`}>
      {m.label}
    </span>
  );
}
