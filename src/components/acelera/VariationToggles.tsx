import { useState } from "react";
import { Plus, X } from "lucide-react";

interface Props {
  variations: string[];
  onChange: (v: string[]) => void;
  count: number;
  onCountChange: (n: number) => void;
  isSimpleMode?: boolean;
}

const PRESETS: string[] = [
  "Fundo azul corporativo",
  "Fundo preto premium",
  "Fundo dourado luxuoso",
  "Apresentador sorrindo confiante",
  "Apresentador expressão séria",
  "Apresentador apontando para o texto",
  "Iluminação dramática cinematográfica",
  "Iluminação clean e brilhante",
  "Estilo editorial sofisticado",
  "Estilo urgente alta energia",
  "Cores vibrantes saturadas",
  "Paleta monocromática",
];

export function VariationToggles({ variations, onChange, count, onCountChange, isSimpleMode }: Props) {
  const [custom, setCustom] = useState("");

  const toggle = (preset: string) => {
    if (variations.includes(preset)) {
      onChange(variations.filter((v) => v !== preset));
    } else {
      onChange([...variations, preset]);
    }
  };

  const addCustom = () => {
    const v = custom.trim();
    if (!v || variations.includes(v)) return;
    onChange([...variations, v]);
    setCustom("");
  };

  const remove = (v: string) => onChange(variations.filter((x) => x !== v));

  const estimatedCredits = Math.ceil(count * 1); // 1 imagem = ~1 crédito

  return (
    <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-slate-900/80 to-slate-950/80 p-5 shadow-[0_0_40px_-15px_rgba(16,185,129,0.35)] backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300/90">
          ◆ Bloco 4 — Variações & Quantidade
        </h3>
        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
          {variations.length} ativ{variations.length === 1 ? "a" : "as"}
        </span>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => {
          const active = variations.includes(p);
          return (
            <button
              key={p}
              type="button"
              onClick={() => toggle(p)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                active
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-100 shadow-[0_0_12px_-2px_rgba(16,185,129,0.5)]"
                  : "border-white/10 bg-white/5 text-white/60 hover:border-white/30 hover:text-white/90"
              }`}
            >
              {p}
            </button>
          );
        })}
      </div>

      {/* Custom variations */}
      <div className="mb-4 flex gap-2">
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value.slice(0, 80))}
          placeholder="Adicionar variação custom..."
          className="flex-1 rounded-md border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white/90 placeholder:text-white/30 focus:border-emerald-400 focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
        />
        <button
          type="button"
          onClick={addCustom}
          disabled={!custom.trim()}
          className="flex items-center gap-1 rounded-md bg-emerald-500/15 px-3 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
        >
          <Plus className="size-3" /> Add
        </button>
      </div>

      {/* Active custom variations chips */}
      {variations.filter((v) => !PRESETS.includes(v)).length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {variations
            .filter((v) => !PRESETS.includes(v))
            .map((v) => (
              <span
                key={v}
                className="flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-500/10 py-0.5 pl-2.5 pr-1 text-[10px] font-medium text-emerald-100"
              >
                {v}
                <button type="button" onClick={() => remove(v)} className="rounded-full p-0.5 hover:bg-white/10">
                  <X className="size-3" />
                </button>
              </span>
            ))}
        </div>
      )}

      {/* Count slider */}
      {!isSimpleMode ? (
        <div className="mt-2 rounded-lg border border-white/10 bg-slate-950/40 p-3">
          <div className="mb-2 flex items-center justify-between">
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/60">
              Quantidade
            </label>
            <span className="font-mono text-lg font-black tabular-nums text-emerald-300">{count}</span>
          </div>
          <input
            type="range"
            min={6}
            max={48}
            step={1}
            value={count}
            onChange={(e) => onCountChange(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
          <div className="mt-1 flex justify-between text-[10px] text-white/40">
            <span>6</span>
            <span className="text-amber-300/80">~{estimatedCredits} créditos</span>
            <span>48</span>
          </div>
        </div>
      ) : (
        <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
          <div className="flex items-center justify-between">
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200/60">
              Quantidade (Modo Simples)
            </label>
            <span className="font-mono text-lg font-black tabular-nums text-amber-300">1</span>
          </div>
          <p className="mt-1 text-[10px] text-amber-200/50 italic">
            Templates "Founder Native" geram 1 imagem por vez para garantir autoridade máxima.
          </p>
        </div>
      )}
    </div>
  );
}
