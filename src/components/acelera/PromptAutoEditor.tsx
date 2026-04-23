import { Wand2 } from "lucide-react";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onRegenerate: () => void;
  productInfo: string;
}

export function PromptAutoEditor({ value, onChange, onRegenerate, productInfo }: Props) {
  const len = value.length;
  const valid = len >= 10;
  const canRegenerate = productInfo.trim().length >= 20;

  return (
    <div className="rounded-2xl border border-violet-500/20 bg-gradient-to-br from-slate-900/80 to-slate-950/80 p-5 shadow-[0_0_40px_-15px_rgba(167,139,250,0.35)] backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-violet-300/90">
          ◆ Bloco 2 — Prompt Auto-Gerado (Editável)
        </h3>
        <button
          type="button"
          onClick={onRegenerate}
          disabled={!canRegenerate}
          className="flex items-center gap-1.5 rounded-md border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-40"
        >
          <Wand2 className="size-3" /> Regerar
        </button>
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 2000))}
        rows={8}
        placeholder="O prompt aparece aqui. Edite à vontade — você pode refinar o tom, estilo visual, ou adicionar referências."
        className="w-full resize-none rounded-lg border border-white/10 bg-slate-950/60 p-3 font-mono text-xs leading-relaxed text-white/90 placeholder:text-white/30 focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-400/40"
      />
      <div className="mt-2 flex items-center justify-between text-[10px] text-white/40">
        <span>{valid ? "Pronto para gerar." : "Prompt vazio — clique em Regerar."}</span>
        <span className="font-mono tabular-nums">{len}/2000</span>
      </div>
    </div>
  );
}
