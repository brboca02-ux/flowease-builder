import { ArrowLeft, Eye, History } from "lucide-react";
import { useState, useMemo } from "react";
import { PromptHistoryPanel } from "./PromptHistoryPanel";
import CryptoJS from "crypto-js";

interface Props {
  referenceImageUrl: string;
  count: number;
  variationsCount: number;
  promptSummary: string;
  fullPrompt: string;
  onBack: () => void;
  batchId?: string | null;
}

export function ActiveSetupSummary({
  referenceImageUrl,
  count,
  variationsCount,
  promptSummary,
  fullPrompt,
  onBack,
  batchId
}: Props) {
  const [showFull, setShowFull] = useState(false);

  const promptHash = useMemo(() => {
    return CryptoJS.SHA256(fullPrompt).toString().substring(0, 12).toUpperCase();
  }, [fullPrompt]);

  return (
    <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-r from-slate-900/90 via-slate-900/60 to-slate-950/90 p-3 shadow-[0_0_30px_-15px_rgba(212,175,55,0.4)] backdrop-blur">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/70 transition hover:bg-white/10"
        >
          <ArrowLeft className="size-3" /> Setup
        </button>

        {referenceImageUrl && (
          <img
            src={referenceImageUrl}
            alt="Ref"
            className="size-14 shrink-0 rounded-lg border border-amber-400/30 object-cover"
          />
        )}

        <div className="flex-1 overflow-hidden">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-amber-300/80">
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5">{count} criativos</span>
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
              {variationsCount} variações
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-white/70">{promptSummary}</p>
        </div>

        <button
          onClick={() => setShowFull((v) => !v)}
          className="flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/70 transition hover:bg-white/10"
        >
          <Eye className="size-3" /> {showFull ? "Ocultar" : "Ver completo"}
        </button>
      </div>

      {showFull && (
        <div className="mt-3 space-y-3">
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-slate-950/80 p-3 font-mono text-[10px] leading-relaxed text-white/70">
            {fullPrompt}
          </pre>
          
          {batchId && (
            <PromptHistoryPanel 
              batchId={batchId} 
              currentPromptHash={promptHash}
            />
          )}
        </div>
      )}
    </div>
  );
}
