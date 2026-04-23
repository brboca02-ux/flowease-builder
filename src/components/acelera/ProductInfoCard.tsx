interface Props {
  value: string;
  onChange: (v: string) => void;
}

export function ProductInfoCard({ value, onChange }: Props) {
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
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 800))}
        rows={6}
        placeholder="Ex: DSV — Defesa contra Superendividamento. Ajudamos pessoas com dívidas a renegociar, limpar o nome e pagar valores justos antes de transferir dinheiro pro banco. Público: brasileiros 30-55 anos, score baixo, com bloqueio judicial ou penhora iminente."
        className="w-full resize-none rounded-lg border border-white/10 bg-slate-950/60 p-3 text-sm leading-relaxed text-white/90 placeholder:text-white/30 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/40"
      />
      {!valid && (
        <p className="mt-2 text-[10px] text-amber-300/80">
          Mínimo 20 caracteres para a IA entender contexto.
        </p>
      )}
    </div>
  );
}
