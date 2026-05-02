interface Props {
  value: string;
  onChange: (v: string) => void;
}

 export function ProductInfoCard({ value, onChange, isLoading }: Props & { isLoading?: boolean }) {
  const len = value.length;
  const valid = len >= 20;

  return (
    <div className="rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-slate-900/80 to-slate-950/80 p-5 shadow-[0_0_40px_-15px_rgba(34,211,238,0.35)] backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300/90">
          ◆ Bloco 3 — Oferta / Nicho
        </h3>
        <span
          className={`font-mono text-[10px] tabular-nums ${
            valid ? "text-emerald-400" : "text-white/40"
          }`}
        >
          {len}/800 {valid ? "✓" : ""}
        </span>
      </div>
        <div className="relative">
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value.slice(0, 800))}
            rows={6}
            placeholder="Ex: Estratégia de Presença Digital para Pequenas Empresas. Foco em negócios locais que precisam de site profissional e autoridade online. Argumento: Seu nicho tem demanda, mas sua presença digital não acompanha. CTA: Consultoria Gratuita."
            className={`w-full resize-none rounded-lg border border-white/10 bg-slate-950/60 p-3 text-sm leading-relaxed text-white/90 placeholder:text-white/30 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/40 transition-all ${isLoading ? 'opacity-50 grayscale' : ''}`}
          />
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex items-center gap-2 rounded-full bg-slate-950/80 px-4 py-2 border border-cyan-500/30">
                <div className="size-2 rounded-full bg-cyan-500 animate-pulse" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Importando...</span>
              </div>
            </div>
          )}
        </div>
      {!valid && (
        <p className="mt-2 text-[10px] text-amber-300/80">
          Mínimo 20 caracteres para a IA entender contexto.
        </p>
      )}
    </div>
  );
}
