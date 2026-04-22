import type { PostStatus } from "@/lib/agenda-api";

const ORDER: PostStatus[] = [
  "scheduled",
  "publishing",
  "sent_to_buffer",
  "awaiting_confirmation",
  "posted",
];
const LABELS: Record<string, string> = {
  scheduled: "Agendado",
  publishing: "Enviando",
  sent_to_buffer: "Em fila",
  awaiting_confirmation: "Aguardando",
  posted: "Publicado",
};

export function PostTimeline({ status }: { status: PostStatus }) {
  if (status === "draft" || status === "error" || status === "unknown") return null;
  const currentIdx = ORDER.indexOf(status);
  return (
    <div className="flex items-center gap-1">
      {ORDER.map((s, i) => {
        const done = i < currentIdx;
        const active = i === currentIdx;
        return (
          <div key={s} className="flex items-center gap-1" title={LABELS[s]}>
            <span
              className={`size-2 rounded-full ${
                done
                  ? "bg-emerald-500"
                  : active
                    ? "animate-pulse bg-primary"
                    : "bg-border"
              }`}
            />
            {i < ORDER.length - 1 && (
              <span className={`h-0.5 w-3 ${done ? "bg-emerald-500" : "bg-border"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
