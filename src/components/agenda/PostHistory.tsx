import { usePostEvents } from "@/lib/agenda-api";

const LABELS: Record<string, string> = {
  created: "Criado",
  updated: "Atualizado",
  scheduled: "Agendado",
  publish_attempt: "Tentando publicar",
  sent_to_buffer: "Enviado ao Buffer",
  awaiting_confirmation: "Aguardando confirmação",
  posted: "Publicado",
  error: "Erro",
  retry: "Nova tentativa",
  manual_retry: "Retry manual",
  reconciled: "Reconciliado",
  duplicated: "Duplicado",
};

export function PostHistory({ postId }: { postId: string }) {
  const { data: events = [] } = usePostEvents(postId);
  if (events.length === 0) return null;
  return (
    <details className="rounded-md border border-border p-3">
      <summary className="cursor-pointer text-xs font-bold uppercase tracking-wider text-muted-foreground">
        Histórico ({events.length})
      </summary>
      <ol className="mt-2 space-y-1 text-xs">
        {events.map((ev) => (
          <li key={ev.id} className="flex items-start gap-2">
            <span className="font-mono text-muted-foreground">
              {new Date(ev.created_at).toLocaleString("pt-BR")}
            </span>
            <span className="font-medium">{LABELS[ev.event_type] ?? ev.event_type}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
