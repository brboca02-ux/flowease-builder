import { AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import type { BatchSlotEvent } from "@/lib/acelera-api";
import { CreativeCard } from "./CreativeCard";

interface Props {
  total: number;
  slots: BatchSlotEvent[];
  onPreviewSlot: (slot: BatchSlotEvent) => void;
  onRetrySlot?: (slot: BatchSlotEvent) => void;
}

export function CreativeGrid({ total, slots, onPreviewSlot, onRetrySlot }: Props) {
  // empty state: ainda não tem total definido nem slot conhecido
  if (total === 0 && slots.length === 0) {
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-white/10 bg-slate-950/40 px-6 py-12 text-center">
        <Sparkles className="mb-3 size-8 text-amber-300/40" />
        <p className="font-mono text-xs uppercase tracking-wider text-white/40">
          Nenhum criativo gerado ainda
        </p>
        <p className="mt-1 text-[11px] text-white/30">
          Configure o setup e clique em "Visualizar Prompt Final" para começar.
        </p>
      </div>
    );
  }

  // monta lista completa preenchendo "queued" para slots ainda não anunciados
  const map = new Map(slots.map((s) => [s.index, s]));
  const full: BatchSlotEvent[] = Array.from({ length: total }).map((_, i) => {
    return map.get(i) ?? ({ index: i, status: "queued" } as BatchSlotEvent);
  });

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      <AnimatePresence>
        {full.map((s, i) => (
          <CreativeCard
            key={s.index}
            slot={s}
            priority={i < 4}
            onPreview={() => onPreviewSlot(s)}
            onRetry={onRetrySlot ? () => onRetrySlot(s) : undefined}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
