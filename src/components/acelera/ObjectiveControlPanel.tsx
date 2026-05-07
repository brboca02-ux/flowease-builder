 import { useState, useEffect } from "react";
import { Crown, Mic2, Briefcase, TrendingUp, GlassWater, Compass, Flame, User, Library, Sparkles, AlertTriangle, CheckCircle2, Trash2, Eye, ShieldCheck, ShieldAlert, ChevronDown, ChevronUp, Zap, Dna, Edit3, Twitter } from "lucide-react";
import { TwitterPostPreview } from "./TwitterPostPreview";
import { cn } from "@/lib/utils";
import {
  OBJECTIVES,
  INTENSITY_LABELS,
  type Objective,
  type Intensity,
  type CarouselSlide,
  validateSlideText,
  scoreOriginality,
  loadLibrary,
  saveToLibrary,
  removeFromLibrary,
  type LibraryEntry,
  composeObjectiveDraft,
  generateVariations,
} from "@/lib/objective-engine";
 import { dnaEngine } from "@/lib/dna-engine";
 import { useAuth } from "@/lib/auth";
 import { toast } from "sonner";

const OBJECTIVE_ICONS: Record<Objective, any> = {
   authority: { icon: Crown, label: "Autoridade" },
   polemic: { icon: Mic2, label: "Polêmica" },
   sales: { icon: Briefcase, label: "Venda" },
   social_proof: { icon: TrendingUp, label: "Prova Social" },
   lifestyle: { icon: GlassWater, label: "Lifestyle" },
   education: { icon: Compass, label: "Educação" },
   founder_native: { icon: User, label: "Founder Native" },
 };

interface Props {
  objective: Objective | null;
  intensity: Intensity;
  injectHuman: boolean;
  copy: string;
  onObjectiveChange: (o: Objective) => void;
  onIntensityChange: (i: Intensity) => void;
  onInjectHumanChange: (v: boolean) => void;
   onApplyTemplate?: (entry: LibraryEntry) => void;
   onGenerateArt?: () => void;
   isGeneratingArt?: boolean;
   currentPrompt?: string;
    coherence?: { score: number; checks: { label: string; passed: boolean; tip?: string }[] };
    carouselScript?: CarouselSlide[];
    onCarouselEdit?: (script: CarouselSlide[]) => void;
}

 export function ObjectiveControlPanel({
   objective,
   intensity,
   injectHuman,
   copy,
   onObjectiveChange,
   onIntensityChange,
   onInjectHumanChange,
    onApplyTemplate,
    onGenerateArt,
    isGeneratingArt,
    currentPrompt,
     coherence,
      carouselScript,
       onCarouselEdit,
       similarityScore = 0,
       trendAlignment = 0,
    }: Props & { similarityScore?: number, trendAlignment?: number, dna?: any }) {
    const { user } = useAuth();
    const [showLibrary, setShowLibrary] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const [editingSlide, setEditingSlide] = useState<number | null>(null);
    const [library, setLibrary] = useState<LibraryEntry[]>(loadLibrary());
    const [variations, setVariations] = useState<{ hook: string; body: string; cta: string }[] | null>(null);
    const originality = scoreOriginality(copy);

    const handleGenerateVariations = () => {
      if (!objective) return;
      const vars = generateVariations(objective, copy);
      setVariations(vars);
    };

   const handleSaveToLibrary = async () => {
     if (!objective) return;
     const entry = saveToLibrary({
       objective,
       intensity,
       copy,
       prompt: currentPrompt || "",
       scoreOriginality: originality.score,
       scoreImpact: 80,
     });
     
     const updatedLib = loadLibrary();
     setLibrary(updatedLib);
     
     // Evolução automática do DNA ao salvar Top Performer
     if (user) {
       try {
         await dnaEngine.learnFromPerformance(user.id, updatedLib);
         toast.success("DNA Evoluído!", {
           description: "Seu estilo editorial foi atualizado com base nesta performance.",
           icon: <Dna className="size-4 text-emerald-400" />,
         });
       } catch (err) {
         console.error("Erro ao evoluir DNA:", err);
       }
     }
   };

   const handleRemove = (id: string) => {
     removeFromLibrary(id);
     setLibrary(loadLibrary());
   };
 
   const handleSlideChange = (index: number, field: 'title' | 'content', value: string) => {
     if (!carouselScript || !onCarouselEdit) return;
     const newScript = [...carouselScript];
     newScript[index] = { ...newScript[index], [field]: value };
     onCarouselEdit(newScript);
   };

  return (
    <div className="rounded-xl border border-amber-500/20 bg-gradient-to-br from-slate-950/80 to-slate-900/80 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="size-3.5 text-amber-400" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
            Posicionamento Editorial
          </span>
        </div>
         <div className="flex items-center gap-2">
           <div className={cn(
             "flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold border transition-all",
             similarityScore < 0.3 
               ? "bg-sky-500/10 text-sky-400 border-sky-500/20" 
               : "bg-amber-500/10 text-amber-400 border-amber-500/20"
           )}>
             {similarityScore < 0.3 ? <ShieldCheck className="size-3" /> : <ShieldAlert className="size-3" />}
             {similarityScore < 0.3 ? "Proteção Ativa" : "Similaridade Alta"}
           </div>
           <button
             onClick={() => setShowLibrary((v) => !v)}
             className="flex items-center gap-1 rounded bg-white/5 px-2 py-0.5 text-[9px] text-white/60 hover:bg-white/10"
           >
             <Library className="size-3" />
             Top {library.length > 0 && `(${library.length})`}
           </button>
         </div>
      </div>

       {/* PICKER DE OBJETIVO */}
       <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(OBJECTIVES) as Objective[]).map((key) => {
            const Icon = OBJECTIVE_ICONS[key].icon;
            const label = OBJECTIVE_ICONS[key].label;
            const active = objective === key;
            return (
              <button
                key={key}
                onClick={() => onObjectiveChange(key)}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-lg border p-2 text-[9px] font-bold uppercase tracking-wide transition-all",
                  active
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-200 shadow-[0_0_0_1px] shadow-amber-400/20"
                    : "border-white/5 bg-white/5 text-white/50 hover:border-white/15 hover:text-white/80",
                )}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            );
          })}
       </div>
 
       {objective && (
         <div className="space-y-2">
           <div className="rounded-lg bg-black/40 p-2 text-[10px] text-white/70 leading-relaxed border border-white/5">
             <span className="text-amber-400 font-bold">Voz:</span> {OBJECTIVES[objective].voice}
           </div>
           
           {OBJECTIVES[objective].examples && (
             <div className="space-y-1.5">
               <span className="text-[9px] font-bold uppercase tracking-widest text-amber-400/60 block px-1">Referências Estratégicas</span>
                <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-hide snap-x px-0.5">
                  {OBJECTIVES[objective].examples.map((ex, i) => {
                    const fullCopy = `${ex.hook}\n\n${ex.body}\n\n${ex.cta}`;
                    return (
                      <button
                        key={i}
                        onClick={() => onApplyTemplate?.({
                          id: `example-${objective}-${i}`,
                          objective,
                          intensity: 2,
                          copy: fullCopy,
                          prompt: "",
                          scoreOriginality: 90,
                          scoreImpact: 85,
                          savedAt: Date.now()
                        })}
                        className="flex-shrink-0 w-[260px] snap-start group text-left transition-transform active:scale-[0.98]"
                      >
                        {objective === 'founder_native' ? (
                          <TwitterPostPreview 
                            name="Founder" 
                            handle="@founder_real" 
                            content={`${ex.hook}\n\n${ex.body}`}
                            className="scale-90 origin-top-left border-white/10 group-hover:border-amber-500/30 transition-colors"
                          />
                        ) : (
                          <div className="p-2.5 rounded-xl bg-white/5 border border-white/5 group-hover:border-amber-500/30 transition-all h-full">
                            <div className="text-[9px] font-bold text-amber-200 mb-1 line-clamp-1 group-hover:text-amber-100 transition-colors">{ex.title}</div>
                            <div className="text-[8px] text-white/40 line-clamp-3 leading-relaxed italic">"{ex.hook}"</div>
                            <div className="mt-2 text-[8px] text-white/60 line-clamp-2 leading-tight">{ex.body}</div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
             </div>
           )}
         </div>
       )}

      {/* INTENSIDADE */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[9px] font-bold uppercase tracking-wider text-white/60 flex items-center gap-1">
            <Flame className="size-3 text-orange-400" />
            Intensidade do Posicionamento
          </span>
          <span className="text-[9px] text-amber-300">{INTENSITY_LABELS[intensity]}</span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {([1, 2, 3] as Intensity[]).map((lvl) => (
            {trendAlignment > 70 && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                <TrendingUp className="size-3" /> Viral Aligned
              </div>
            )}
            <button
              key={lvl}
              onClick={() => onIntensityChange(lvl)}
              className={cn(
                "rounded py-1.5 text-[9px] font-bold transition-all",
                intensity === lvl
                  ? lvl === 1
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                    : lvl === 2
                    ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                    : "bg-rose-500/20 text-rose-300 border border-rose-400/40"
                  : "bg-white/5 text-white/40 border border-white/5 hover:text-white/70",
              )}
            >
              {lvl === 1 ? "Leve" : lvl === 2 ? "Médio" : "Agressivo"}
            </button>
          ))}
        </div>
      </div>

      {/* BASTIDOR HUMANO */}
      <label className="flex items-start gap-2 cursor-pointer rounded-lg bg-black/30 p-2 border border-white/5 hover:border-white/10">
        <input
          type="checkbox"
          checked={injectHuman}
          onChange={(e) => onInjectHumanChange(e.target.checked)}
          className="mt-0.5 accent-amber-500"
        />
        <div className="flex-1">
          <div className="flex items-center gap-1 text-[10px] font-bold text-white/80">
            <User className="size-3 text-sky-400" />
            Camada Humana / Bastidor
          </div>
          <p className="text-[9px] text-white/50 leading-snug">
            Quebra o excesso de polimento — adiciona textura humana à copy e imperfeição visual à imagem.
          </p>
        </div>
      </label>

      {/* SCORE DE ORIGINALIDADE */}
      {copy && copy.length > 30 && (
        <div
          className={cn(
            "rounded-lg p-2 border text-[10px] space-y-1",
            originality.verdict === "original"
              ? "border-emerald-500/30 bg-emerald-500/5"
              : originality.verdict === "ok"
              ? "border-amber-500/30 bg-amber-500/5"
              : "border-rose-500/40 bg-rose-500/10",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase tracking-wider text-[9px] flex items-center gap-1">
              {originality.verdict === "generico" ? (
                <AlertTriangle className="size-3 text-rose-400" />
              ) : (
                <CheckCircle2 className="size-3 text-emerald-400" />
              )}
              Originalidade
            </span>
            <span
              className={cn(
                "font-black",
                originality.verdict === "original"
                  ? "text-emerald-300"
                  : originality.verdict === "ok"
                  ? "text-amber-300"
                  : "text-rose-300",
              )}
            >
              {originality.score}/100
            </span>
          </div>
          {originality.genericMatches.length > 0 && (
            <p className="text-rose-200/80 text-[9px]">
              Frases genéricas: {originality.genericMatches.slice(0, 3).join(", ")}
            </p>
          )}
          {originality.duplicateRecent && (
            <p className="text-rose-200/80 text-[9px]">⚠ Copy similar já gerada recentemente.</p>
          )}
          {originality.signalMatches > 0 && (
            <p className="text-emerald-200/70 text-[9px]">
              ✓ {originality.signalMatches} sinal(is) de especificidade detectado(s)
            </p>
          )}
        </div>
      )}

      {/* AÇÕES */}
        {objective && copy && copy.length > 30 && (
          <div className="flex gap-1.5">
            <button
              onClick={handleSaveToLibrary}
              className="flex-1 rounded bg-white/5 hover:bg-amber-500/20 py-1.5 text-[9px] font-bold text-white/70 hover:text-amber-200 transition-colors flex items-center justify-center gap-1"
            >
              <Library className="size-3" />
               Salvar Top
             </button>
              <div className="flex-1 flex flex-col gap-1">
                <button
                  onClick={handleGenerateVariations}
                  className="w-full rounded bg-amber-500/10 hover:bg-amber-500/25 py-1.5 text-[9px] font-bold text-amber-400 hover:text-amber-300 transition-colors flex items-center justify-center gap-1 border border-amber-500/20"
                >
                  <Zap className="size-3" />
                  Variar 3x (Native)
                </button>
              </div>
      {/* VARIAÇÕES NATIVAS */}
      {variations && (
        <div className="space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center justify-between px-1">
            <span className="text-[9px] font-bold uppercase tracking-widest text-amber-400/80">Escolha uma Variação</span>
            <button onClick={() => setVariations(null)} className="text-[9px] text-white/40 hover:text-white">Fechar</button>
          </div>
          <div className="grid gap-2">
            {variations.map((v, i) => (
              <button
                key={i}
                onClick={() => {
                  onApplyTemplate?.({
                    id: `var-${i}`,
                    objective: objective!,
                    intensity,
                    copy: `${v.hook}\n\n${v.body}\n\n${v.cta}`,
                    prompt: "",
                    scoreOriginality: 90,
                    scoreImpact: 85,
                    savedAt: Date.now()
                  });
                  setVariations(null);
                }}
                className="text-left group transition-transform active:scale-[0.98]"
              >
                <TwitterPostPreview 
                  name="Founder" 
                  handle="@founder_real" 
                  content={`${v.hook}\n\n${v.body}`}
                  className="border-white/10 group-hover:border-amber-500/30 transition-colors py-3"
                />
              </button>
            ))}
          </div>
        </div>
      )}

           </div>
        )}

       {/* PREVIEW E COERÊNCIA */}
       {objective && (
         <div className="space-y-2">
           <button
             onClick={() => setShowPreview(!showPreview)}
             className="w-full flex items-center justify-between rounded-lg bg-white/5 p-2 border border-white/5 hover:bg-white/10 transition-colors"
           >
             <div className="flex items-center gap-2">
               <Eye className="size-3.5 text-sky-400" />
               <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                 Preview de Prompt & Roteiro
               </span>
             </div>
             {showPreview ? <ChevronUp className="size-3.5 text-white/40" /> : <ChevronDown className="size-3.5 text-white/40" />}
           </button>
 
           {showPreview && (
             <div className="rounded-lg bg-black/60 p-3 border border-white/10 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
               {/* SCORE DE COERÊNCIA */}
               {coherence && (
                 <div className="space-y-2">
                   <div className="flex items-center justify-between">
                     <span className="text-[9px] font-bold uppercase tracking-widest text-white/50 flex items-center gap-1">
                       <ShieldCheck className="size-3 text-emerald-400" />
                       Score de Coerência
                     </span>
                     <span className={cn(
                       "text-[10px] font-black",
                       coherence.score >= 80 ? "text-emerald-400" : coherence.score >= 50 ? "text-amber-400" : "text-rose-400"
                     )}>
                       {Math.round(coherence.score)}%
                     </span>
                   </div>
                   <div className="flex flex-wrap gap-1">
                     {coherence.checks.map((c, i) => (
                       <div
                         key={i}
                         className={cn(
                           "rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase border",
                           c.passed ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-white/5 border-white/10 text-white/30"
                         )}
                         title={c.tip}
                       >
                         {c.label}
                       </div>
                     ))}
                   </div>
                 </div>
               )}
 
               {/* PROMPT VISUAL */}
               <div className="space-y-1.5">
                 <span className="text-[9px] font-bold uppercase tracking-widest text-amber-400/80">
                   Prompt Visual Completo
                 </span>
                 <div className="rounded bg-black/40 p-2 text-[9px] text-white/60 leading-relaxed font-mono italic border border-white/5 max-h-24 overflow-y-auto">
                   {currentPrompt || "Selecione um objetivo para gerar o prompt..."}
                 </div>
               </div>
 
               {/* BOTÃO DE GERAÇÃO FINAL */}
               <button
                 onClick={onGenerateArt}
                 disabled={isGeneratingArt}
                 className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-500 py-2.5 text-[11px] font-black uppercase tracking-widest text-slate-950 hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50"
               >
                 {isGeneratingArt ? (
                   <>
                     <Sparkles className="size-4 animate-spin" />
                     Gerando Arte Premium...
                   </>
                 ) : (
                   <>
                     <Zap className="size-4" />
                     Gerar Arte Final Impactante
                   </>
                 )}
               </button>
 
               {/* ROTEIRO (SE CARROSSEL) */}
               {carouselScript && carouselScript.length > 0 && (
                 <div className="space-y-2">
                   <span className="text-[9px] font-bold uppercase tracking-widest text-sky-400/80">
                     Roteiro de 7 Slides (Editável)
                   </span>
                   <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                     {carouselScript.map((slide, i) => {
                       const validation = validateSlideText(slide.content);
                       return (
                         <div key={i} className="rounded bg-white/5 p-2 border border-white/5 group relative">
                           <div className="flex items-center justify-between mb-1">
                             <span className="text-[8px] font-black text-white/30 uppercase">{slide.step}</span>
                             <button 
                               onClick={() => setEditingSlide(editingSlide === i ? null : i)}
                               className="text-white/20 hover:text-amber-400 transition-colors"
                             >
                               <Edit3 className="size-3" />
                             </button>
                           </div>
                           
                           {editingSlide === i ? (
                             <div className="space-y-2 py-1">
                               <input 
                                 value={slide.title}
                                 onChange={(e) => handleSlideChange(i, 'title', e.target.value)}
                                 className="w-full bg-black/40 border border-amber-500/30 rounded px-1.5 py-0.5 text-[10px] text-amber-200 outline-none"
                               />
                               <textarea 
                                 value={slide.content}
                                 onChange={(e) => handleSlideChange(i, 'content', e.target.value)}
                                 rows={3}
                                 className="w-full bg-black/40 border border-amber-500/30 rounded px-1.5 py-0.5 text-[9px] text-white/80 outline-none resize-none"
                               />
                             </div>
                           ) : (
                             <>
                               <div className="text-[10px] font-bold text-amber-200 leading-tight mb-1">{slide.title}</div>
                               <div className="text-[9px] text-white/60 leading-snug">{slide.content}</div>
                             </>
                           )}

                           {!validation.valid && (
                             <div className="mt-1 flex items-center gap-1 text-[8px] text-rose-400 font-bold uppercase">
                               <AlertTriangle className="size-2.5" />
                               {validation.warning}
                             </div>
                           )}
                         </div>
                       );
                     })}
                   </div>
                 </div>
               )}
             </div>
           )}
         </div>
       )}
 
       {/* BIBLIOTECA */}
       {showLibrary && (
        <div className="rounded-lg bg-black/50 p-2 border border-white/10 max-h-40 overflow-y-auto space-y-1">
          {library.length === 0 ? (
            <p className="text-[9px] text-white/40 text-center py-2">
              Salve gerações vencedoras aqui para reusar como template.
            </p>
          ) : (
            library
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-1 rounded bg-white/5 p-1.5 text-[9px] hover:bg-white/10"
                >
                  <button
                    onClick={() => onApplyTemplate?.(entry)}
                    className="flex-1 text-left"
                  >
                    <div className="font-bold text-amber-300 uppercase tracking-wider">
                      {OBJECTIVES[entry.objective].label} · L{entry.intensity} · {entry.scoreOriginality}/100
                    </div>
                    <div className="text-white/60 line-clamp-2 mt-0.5">
                      {entry.copy.slice(0, 100)}…
                    </div>
                  </button>
                  <button
                    onClick={() => handleRemove(entry.id)}
                    className="text-rose-400/60 hover:text-rose-400 p-0.5"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  );
}
