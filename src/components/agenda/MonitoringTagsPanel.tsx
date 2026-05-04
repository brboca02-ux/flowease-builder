/**
 * MonitoringTagsPanel — painel interativo de "Tags de Monitoramento" do
 * Trend Scanner DSV.
 *
 * - Tags-padrão DSV (jurídicas, score/cadastro, reabilitação) sempre presentes;
 *   o usuário ativa/desativa via toggle (chip).
 * - Pode adicionar tags custom (ex.: "leilão de imóvel"). Custom podem ser removidas.
 * - Estado persistido em localStorage por usuário (chave única do device).
 * - Validação: mínimo 3 tags ativas (o componente avisa, mas o gating fica no pai).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, RotateCcw, Target, X } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "dsv:monitoring_tags:v1";
const MIN_ACTIVE = 3;
const MAX_TAGS = 30;
const MAX_TAG_LEN = 32;

 type Group = "Presença Digital" | "Mercado & Oportunidade" | "Estratégia Local";

interface DefaultTag {
  slug: string;
  label: string;
  group: Group;
}

 export const DEFAULT_TAGS: DefaultTag[] = [
   { slug: "site profissional", label: "Site Profissional", group: "Presença Digital" },
   { slug: "autoridade online", label: "Autoridade Online", group: "Presença Digital" },
   { slug: "identidade visual", label: "Identidade Visual", group: "Presença Digital" },
   { slug: "redes sociais", label: "Gestão de Redes", group: "Presença Digital" },
   { slug: "trafego pago", label: "Tráfego Pago", group: "Presença Digital" },
   { slug: "validação de nicho", label: "Validação de Nicho", group: "Mercado & Oportunidade" },
   { slug: "analise de mercado", label: "Análise de Mercado", group: "Mercado & Oportunidade" },
   { slug: "score de oportunidade", label: "Score de Oportunidade", group: "Mercado & Oportunidade" },
   { slug: "projecao de crescimento", label: "Projeção de Crescimento", group: "Mercado & Oportunidade" },
   { slug: "potencial de receita", label: "Potencial de Receita", group: "Mercado & Oportunidade" },
   { slug: "demanda local", label: "Demanda Local", group: "Estratégia Local" },
   { slug: "negocio local", label: "Negócio Local", group: "Estratégia Local" },
   { slug: "prospecção digital", label: "Prospecção Digital", group: "Estratégia Local" },
   { slug: "baixa concorrencia", label: "Baixa Concorrência", group: "Estratégia Local" },
   { slug: "presença google", label: "Presença no Google", group: "Estratégia Local" },
 ];

const DEFAULT_SLUGS = new Set(DEFAULT_TAGS.map((t) => t.slug));
const DEFAULT_ACTIVE = DEFAULT_TAGS.map((t) => t.slug);

interface PersistedState {
  active: string[]; // slugs ativos (defaults + custom)
  custom: string[]; // slugs custom criados pelo usuário
}

function normalizeSlug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TAG_LEN);
}

function loadState(): PersistedState {
  if (typeof window === "undefined") return { active: DEFAULT_ACTIVE, custom: [] };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { active: DEFAULT_ACTIVE, custom: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const custom = Array.isArray(parsed.custom)
      ? parsed.custom.map(normalizeSlug).filter(Boolean).slice(0, MAX_TAGS)
      : [];
    const allValid = new Set<string>([...DEFAULT_SLUGS, ...custom]);
    const active = Array.isArray(parsed.active)
      ? parsed.active.map(normalizeSlug).filter((s) => allValid.has(s))
      : DEFAULT_ACTIVE;
    return { active, custom };
  } catch {
    return { active: DEFAULT_ACTIVE, custom: [] };
  }
}

function saveState(state: PersistedState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* quota / disabled — ignorar */
  }
}

interface MonitoringTagsPanelProps {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

export function MonitoringTagsPanel({ value, onChange, disabled }: MonitoringTagsPanelProps) {
  const [custom, setCustom] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const initialized = useRef(false);

  // Hidrata do localStorage uma única vez e propaga para o pai.
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const s = loadState();
    setCustom(s.custom);
    onChange(s.active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persiste sempre que muda algo.
  useEffect(() => {
    if (!initialized.current) return;
    saveState({ active: value, custom });
  }, [value, custom]);

  const activeSet = useMemo(() => new Set(value), [value]);

  function toggle(slug: string) {
    if (disabled) return;
    if (activeSet.has(slug)) {
      onChange(value.filter((s) => s !== slug));
    } else {
      onChange([...value, slug]);
    }
  }

  function addCustom() {
    const slug = normalizeSlug(draft);
    if (!slug) {
      setDraft("");
      return;
    }
    if (DEFAULT_SLUGS.has(slug) || custom.includes(slug)) {
      // Já existe — só ativa.
      if (!activeSet.has(slug)) onChange([...value, slug]);
      setDraft("");
      return;
    }
    if (custom.length + DEFAULT_SLUGS.size >= MAX_TAGS) {
      setDraft("");
      return;
    }
    setCustom((prev) => [...prev, slug]);
    onChange([...value, slug]);
    setDraft("");
  }

  function removeCustom(slug: string) {
    if (disabled) return;
    setCustom((prev) => prev.filter((s) => s !== slug));
    onChange(value.filter((s) => s !== slug));
  }

  function restoreDefaults() {
    if (disabled) return;
    setCustom([]);
    onChange(DEFAULT_ACTIVE);
  }

  const grouped = useMemo(() => {
     const map: Record<Group, DefaultTag[]> = {
       "Presença Digital": [],
       "Mercado & Oportunidade": [],
       "Estratégia Local": [],
     };
    for (const t of DEFAULT_TAGS) map[t.group].push(t);
    return map;
  }, []);

  const activeCount = value.length;
  const belowMin = activeCount < MIN_ACTIVE;

  return (
    <Card className="space-y-3 border-primary/30 bg-primary/[0.02] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Target className="size-4 text-primary" />
        <h3 className="text-sm font-semibold">Tags de Monitoramento</h3>
        <span
          className={cn(
            "ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold",
            belowMin
              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          )}
        >
          {activeCount} ativa{activeCount === 1 ? "" : "s"}
          {belowMin ? ` · mínimo ${MIN_ACTIVE}` : ""}
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={restoreDefaults}
          disabled={disabled}
          className="h-7 gap-1 text-[11px]"
        >
          <RotateCcw className="size-3" /> Restaurar padrão
        </Button>
      </div>

       <p className="text-xs text-muted-foreground">
        Selecione os sinais e insights estratégicos que a IA deve priorizar. 
        As tags guiam a análise de mercado e a geração de conteúdo do seu perfil.
       </p>

      <div className="space-y-2.5">
        {(Object.keys(grouped) as Group[]).map((group) => (
          <div key={group} className="space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {group}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {grouped[group].map((t) => {
                const active = activeSet.has(t.slug);
                return (
                  <button
                    key={t.slug}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggle(t.slug)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-amber-500/60 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-200"
                        : "border-input bg-muted/40 text-muted-foreground hover:bg-muted",
                      disabled && "opacity-50",
                    )}
                  >
                    {active ? "✓ " : ""}
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {custom.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Custom
            </span>
            <div className="flex flex-wrap gap-1.5">
              {custom.map((slug) => {
                const active = activeSet.has(slug);
                return (
                  <span
                    key={slug}
                    className={cn(
                      "group inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                        : "border-input bg-muted/40 text-muted-foreground",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggle(slug)}
                      disabled={disabled}
                      className="outline-none"
                    >
                      {active ? "✓ " : ""}
                      {slug}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustom(slug)}
                      disabled={disabled}
                      title="Remover tag"
                      className="rounded-full p-0.5 hover:bg-rose-500/15 hover:text-rose-600"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder="Nova tag (ex: leilão de imóvel)"
          maxLength={MAX_TAG_LEN}
          disabled={disabled}
          className="h-8 max-w-xs text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={addCustom}
          disabled={disabled || !draft.trim()}
          className="h-8 gap-1 text-xs"
        >
          <Plus className="size-3" /> Adicionar
        </Button>
      </div>
    </Card>
  );
}
