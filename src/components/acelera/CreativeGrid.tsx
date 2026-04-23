import { AnimatePresence } from "framer-motion";
import type { BatchSlotEvent } from "@/lib/acelera-api";
import { CreativeCard } from "./CreativeCard";

interface Props {
  total: number;
  slots: BatchSlotEvent[];
  onPreviewSlot: (slot: BatchSlotEvent) => void;
}

export function CreativeGrid({ total, slots, onPreviewSlot }: Props) {
  // monta lista completa preenchendo "queued" para slots ainda não anunciados
  const map = new Map(slots.map((s) => [s.index, s]));
  const full: BatchSlotEvent[] = Array.from({ length: total }).map((_, i) => {
    return map.get(i) ?? { index: i, status: "queued" as const };
  });

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      <AnimatePresence>
        {full.map((s) => (
          <CreativeCard key={s.index} slot={s} onPreview={() => onPreviewSlot(s)} />
        ))}
      </AnimatePresence>
    </div>
  );
}
