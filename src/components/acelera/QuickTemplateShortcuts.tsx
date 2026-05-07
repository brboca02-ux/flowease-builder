import { useMemo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Wand2, Zap, Search, Filter, X } from "lucide-react";
import { useContentProfile, CATEGORY_META, type ContentCategory } from "@/lib/agenda-api";
import { buildGenerationContext } from "@/lib/generation-context";
import { generateDynamicTemplates, type DynamicTemplate, type DynamicTemplateKind } from "@/lib/dynamic-templates";
import type { Objective } from "@/lib/objective-engine";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const KIND_TO_OBJECTIVE: Record<DynamicTemplateKind, Objective> = {
  autoridade: "authority",
  educativo: "education",
  checklist: "education",
  carrossel: "education",
  dor: "polemic",
  objecao: "authority",
  gancho_rapido: "lifestyle",
  oportunidade: "sales",
  cta_consultivo: "sales",
  cta_comercial: "sales",
  reel_curto: "lifestyle",
  legenda_pronta: "lifestyle",
  autoridade_direta: "authority",
  venda_direta: "sales",
  prova_social_resultado: "social_proof",
  polemica_opiniao: "polemic",
  lifestyle_valores: "lifestyle",
};

export const OBJECTIVE_LABELS: Record<Objective, string> = {
  authority: "Autoridade",
  polemic: "Polêmico",
  sales: "Vendas",
  social_proof: "Prova Social",
  lifestyle: "Lifestyle",
  education: "Educação",
  founder_native: "Founder Native",
};

export const KIND_LABEL: Record<DynamicTemplateKind, string> = {
  autoridade: "Autoridade",
  educativo: "Educativo",
  checklist: "Checklist",
  carrossel: "Carrossel",
  dor: "Dor real",
  objecao: "Quebra de objeção",
  gancho_rapido: "Gancho rápido",
  oportunidade: "Oportunidade",
  cta_consultivo: "CTA consultivo",
  cta_comercial: "CTA comercial",
  reel_curto: "Reel curto",
  legenda_pronta: "Legenda pronta",
  autoridade_direta: "Autoridade Direta",
  venda_direta: "Venda Direta",
  prova_social_resultado: "Prova Social",
  polemica_opiniao: "Polêmica",
  lifestyle_valores: "Lifestyle",
};

export interface AppliedTemplate {
  id: string;
  headline: string;
  body: string;
  cta: string;
  objective: Objective;
  template: DynamicTemplate;
}

function deriveCTA(caption: string): string {
  const lines = caption.split("\n").map((l) => l.trim()).filter(Boolean);
  const ctaLine = [...lines].reverse().find((l) => /^(👉|🎯|✅|⏳)/.test(l));
  if (ctaLine) return ctaLine.replace(/^[^\p{L}\p{N}]+/u, "").slice(0, 60).trim() || "Saiba Mais";
  const last = lines[lines.length - 1];
  if (last && last.length < 60) return last;
  return "Saiba Mais";
}

export function mapTemplateToApplied(t: DynamicTemplate): AppliedTemplate {
  return {
    id: t.id,
    headline: t.name,
    body: `${t.hook}\n\n${t.caption}`,
    cta: deriveCTA(t.caption),
    objective: KIND_TO_OBJECTIVE[t.kind] ?? "authority",
    template: t,
  };
}

interface Props {
  onUseTemplate: (applied: AppliedTemplate) => void;
  selectedId?: string | null;
  objectiveFilter?: string | null;
  hideToolbar?: boolean;
  layout?: "grid" | "grid-cols-2";
}

export function QuickTemplateShortcuts({ 
  onUseTemplate, 
  selectedId, 
  objectiveFilter: externalObjectiveFilter,
  hideToolbar = false,
  layout = "grid"
}: Props) {
  const { data: profile } = useContentProfile();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [objectiveFilter, setObjectiveFilter] = useState<string>(externalObjectiveFilter || "all");

  useEffect(() => {
    if (externalObjectiveFilter) {
      setObjectiveFilter(externalObjectiveFilter);
    }
  }, [externalObjectiveFilter]);

  const ctx = useMemo(() => buildGenerationContext(profile ?? null), [profile]);
  const allTemplates = useMemo(() => generateDynamicTemplates(ctx), [ctx.fingerprint]);

  const filteredTemplates = useMemo(() => {
    return allTemplates.filter((t) => {
      const objective = KIND_TO_OBJECTIVE[t.kind];
      const matchesSearch = 
        t.name.toLowerCase().includes(search.toLowerCase()) || 
        t.hook.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = categoryFilter === "all" || t.category === categoryFilter;
      const matchesObjective = objectiveFilter === "all" || objective === objectiveFilter;

      return matchesSearch && matchesCategory && matchesObjective;
    });
  }, [allTemplates, search, categoryFilter, objectiveFilter]);

  const objectives = useMemo(() => {
    const set = new Set<Objective>();
    allTemplates.forEach(t => set.add(KIND_TO_OBJECTIVE[t.kind]));
    return Array.from(set);
  }, [allTemplates]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    allTemplates.forEach(t => set.add(t.category));
    return Array.from(set);
  }, [allTemplates]);

  return (
    <div className="space-y-4">
      {/* Toolbar: Busca e Filtros - Condicional */}
      {!hideToolbar && (
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-white/30" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título ou gancho..."
              className="pl-9 bg-white/5 border-white/10 text-xs h-9 focus:border-amber-500/50"
            />
            {search && (
              <button 
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          
          <div className="flex gap-2">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[140px] bg-white/5 border-white/10 text-[10px] h-9 font-bold uppercase tracking-wider">
                <div className="flex items-center gap-2">
                  <Filter className="size-3 text-amber-500" />
                  <SelectValue placeholder="Categoria" />
                </div>
              </SelectTrigger>
              <SelectContent className="bg-slate-950 border-white/10 text-white">
                <SelectItem value="all" className="text-[10px] font-bold uppercase">Todas Categorias</SelectItem>
                {categories.map(cat => {
                  const categoryKey = cat as ContentCategory;
                  return (
                    <SelectItem key={cat} value={cat} className="text-[10px] font-bold uppercase">
                      {CATEGORY_META[categoryKey]?.label || cat}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            <Select value={objectiveFilter} onValueChange={setObjectiveFilter}>
              <SelectTrigger className="w-[140px] bg-white/5 border-white/10 text-[10px] h-9 font-bold uppercase tracking-wider">
                <div className="flex items-center gap-2">
                  <Zap className="size-3 text-amber-500" />
                  <SelectValue placeholder="Objetivo" />
                </div>
              </SelectTrigger>
              <SelectContent className="bg-slate-950 border-white/10 text-white">
                <SelectItem value="all" className="text-[10px] font-bold uppercase">Todos Objetivos</SelectItem>
                {objectives.map(obj => (
                  <SelectItem key={obj} value={obj} className="text-[10px] font-bold uppercase">
                    {OBJECTIVE_LABELS[obj] || obj}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      <div className={cn(
        "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:overflow-visible md:px-0",
        layout === "grid" ? "md:grid-cols-3 lg:grid-cols-4" : "md:grid-cols-2"
      )}>
        {filteredTemplates.length === 0 ? (
          <div className="col-span-full py-12 flex flex-col items-center justify-center text-center">
            <Search className="size-8 text-white/10 mb-2" />
            <p className="text-sm text-white/40">Nenhum template encontrado com esses filtros.</p>
            <button 
              onClick={() => { setSearch(""); setCategoryFilter("all"); setObjectiveFilter("all"); }}
              className="mt-2 text-xs text-amber-500 hover:underline"
            >
              Limpar todos os filtros
            </button>
          </div>
        ) : (
          filteredTemplates.map((t, i) => {
            const meta = CATEGORY_META[t.category];
            const active = selectedId === t.id;
            const ctaPreview = deriveCTA(t.caption);

            return (
              <motion.button
                key={t.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}
                onClick={() => onUseTemplate(mapTemplateToApplied(t))}
                className={cn(
                  "group relative flex w-[260px] shrink-0 snap-start flex-col gap-2.5 rounded-xl border p-3 text-left transition-all md:w-auto",
                  active
                    ? "border-amber-500/60 bg-amber-500/10 shadow-[0_0_24px_-8px_rgba(212,175,55,0.5)]"
                    : "border-white/10 bg-white/[0.03] hover:border-amber-500/30 hover:bg-white/[0.06] hover:shadow-[0_0_18px_-10px_rgba(212,175,55,0.4)]",
                )}
              >
                {/* Header: categoria + objetivo */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white"
                    style={{ background: meta.color }}
                  >
                    {meta.emoji} {meta.label}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300/80">
                    {KIND_LABEL[t.kind]}
                  </span>
                </div>

                {/* Título */}
                <h3 className="line-clamp-2 text-[13px] font-bold leading-tight text-white">
                  {t.name}
                </h3>

                {/* Mini preview */}
                <div className="rounded-lg border border-white/5 bg-black/30 p-2">
                  <p className="line-clamp-1 text-[10px] font-semibold text-amber-200/80">
                    💡 {t.hook}
                  </p>
                  <p className="mt-1 line-clamp-2 whitespace-pre-line text-[10px] leading-snug text-white/55">
                    {t.caption.split("\n").filter(Boolean).slice(0, 2).join(" ")}
                  </p>
                </div>

                {/* CTA preview */}
                <div className="flex items-center gap-1 text-[10px] text-emerald-400/90">
                  <Zap className="size-3 shrink-0" />
                  <span className="line-clamp-1 font-semibold">{ctaPreview}</span>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap gap-1">
                  {t.hashtags.slice(0, 3).map((h) => (
                    <span
                      key={h}
                      className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-white/50"
                    >
                      {h}
                    </span>
                  ))}
                </div>

                {/* Botão "Usar Template" */}
                <div
                  className={cn(
                    "mt-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all",
                    active
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white/5 text-white/70 group-hover:bg-amber-500 group-hover:text-slate-950",
                  )}
                >
                  <Wand2 className="size-3" />
                  Usar Template
                </div>
              </motion.button>
            );
          })
        )}
      </div>
    </div>
  );
}
