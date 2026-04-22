import type { PostStatus } from "@/lib/agenda-api";
import { Check } from "lucide-react";

const STEPS: { status: PostStatus; label: string }[] = [
  { status: "draft", label: "Criado" },
  { status: "scheduled", label: "Agendado" },
  { status: "sent_to_buffer", label: "Buffer" },
  { status: "awaiting_confirmation", label: "Aguardando" },
  { status: "posted", label: "Publicado" },
];

const ORDER: Record<PostStatus, number> = {
  draft: 0,
  scheduled: 1,
  in_transit: 2,
  publishing: 2,
  sent_to_buffer: 2,
  awaiting_confirmation: 3,
  posted: 4,
  error: -1,
  unknown: -1,
};

export function StatusTimelineHorizontal({ status }: { status: PostStatus }) {
  const current = ORDER[status];
  const isError = status === "error";

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
        Linha do tempo
      </h4>
      <div className="relative flex items-center justify-between">
        <div className="absolute left-3 right-3 top-3 h-0.5 bg-border" />
        <div
          className={`absolute left-3 top-3 h-0.5 transition-all ${isError ? "bg-red-500" : "bg-emerald-500"}`}
          style={{
            width: `calc(${Math.max(0, current) / (STEPS.length - 1)} * (100% - 24px))`,
          }}
        />
        {STEPS.map((step, idx) => {
          const done = current > idx;
          const active = current === idx;
          return (
            <div key={step.status} className="relative z-10 flex flex-col items-center gap-1">
              <div
                className={`grid size-6 place-items-center rounded-full border-2 transition-all ${
                  isError && active
                    ? "border-red-500 bg-red-500 text-white"
                    : done
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : active
                        ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/40 animate-pulse"
                        : "border-border bg-card text-muted-foreground"
                }`}
              >
                {done ? <Check className="size-3" /> : <span className="text-[9px] font-bold">{idx + 1}</span>}
              </div>
              <span
                className={`text-[10px] font-medium ${active ? "text-foreground" : "text-muted-foreground"}`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
