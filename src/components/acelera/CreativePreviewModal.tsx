import { motion, AnimatePresence } from "framer-motion";
import { X, Download, ExternalLink } from "lucide-react";
import type { BatchSlotEvent } from "@/lib/acelera-api";
import { toast } from "sonner";

interface Props {
  slot: BatchSlotEvent | null;
  prompt: string;
  onClose: () => void;
}

export function CreativePreviewModal({ slot, prompt, onClose }: Props) {
  const open = slot !== null && (slot.status === "done" || (slot.status as string) === "completed") && !!slot.imageUrl;

  async function download() {
    if (!slot?.imageUrl) return;
    try {
      const r = await fetch(slot.imageUrl);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `acelera-criativo-${String((slot.index || 0) + 1).padStart(3, "0")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Falha ao baixar");
    }
  }

  return (
    <AnimatePresence>
      {open && slot && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="relative grid max-h-[88vh] w-full max-w-5xl gap-0 overflow-hidden rounded-2xl border border-amber-500/30 bg-slate-950 shadow-[0_0_60px_-10px_rgba(212,175,55,0.4)] md:grid-cols-[minmax(0,1fr)_320px]"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid place-items-center bg-slate-950 p-4">
              {slot.imageUrl && (
                <img
                  src={slot.imageUrl}
                  alt={`Criativo ${slot.index + 1}`}
                  className="max-h-[80vh] w-auto rounded-lg object-contain"
                />
              )}
            </div>
            <div className="flex flex-col border-l border-white/10 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Criativo #{String(slot.index + 1).padStart(2, "0")}
                  </p>
                  {slot.variation && (
                    <p className="mt-1 text-xs text-white/70">
                      Variação: <span className="font-medium text-emerald-300">{slot.variation}</span>
                    </p>
                  )}
                </div>
                <button onClick={onClose} className="rounded-md p-1 text-white/50 hover:bg-white/10 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>

              <div className="mb-3 flex gap-2">
                <button
                  onClick={download}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <Download className="size-3.5" /> Baixar
                </button>
                {slot.imageUrl && (
                  <a
                    href={slot.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-white/80 transition hover:bg-white/10"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>

              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white/50">
                Prompt usado neste slot
              </p>
              <pre className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-slate-950 p-3 font-mono text-[10px] leading-relaxed text-white/70">
                {prompt || "—"}
              </pre>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
