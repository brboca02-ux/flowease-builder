import { AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import { QueryFallback } from "@/components/ui/query-fallback";
import type { BatchSlotEvent } from "@/lib/acelera-api";
import { CreativeCard } from "./CreativeCard";

interface Props {
  total: number;
  slots: BatchSlotEvent[];
   onPreviewSlot: (slot: BatchSlotEvent, tab?: any) => void;
  onRetrySlot?: (slot: BatchSlotEvent) => void;
}

export function CreativeGrid({ total, slots, onPreviewSlot, onRetrySlot }: Props) {
  // empty state: ainda não tem total definido nem slot conhecido
  if (total === 0 && slots.length === 0) {
    return (
      <QueryFallback 
        type="empty" 
        title="Aguardando Geração" 
        message="Configure o setup acima e inicie o motor para ver os criativos aqui."
        className="bg-slate-950/40 border-white/10 text-white"
      />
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
             onPreview={(tab) => onPreviewSlot(s, tab)}
            onRetry={onRetrySlot ? () => onRetrySlot(s) : undefined}
            onPreviewPartial={() => onPreviewSlot(s)}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
