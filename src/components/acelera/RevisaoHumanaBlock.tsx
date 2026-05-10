/**
 * Bloco 5 — Revisão Humana.
 *
 * 100% conectado ao store global `useRevisaoHumanaStore`. Sem dados mockados.
 * Lista somente rascunhos enviados ao Acelera IA via `sendToReview`.
 *
 * Itens são ordenados por prioridade (não-finais primeiro, score crescente,
 * mais alertas primeiro, mais antigos primeiro). Itens "rejeitados" são
 * filtrados; "agendados" aparecem na aba dedicada "Agendados".
 *
 * O id `acelera-bloco5` no `<section>` é o âncora usada por outras telas
 * (ex: Rascunhos) para fazer scroll programático após enviar um item.
 */

import { useMemo, useState, useEffect } from "react";
import { Tag, Inbox, AlertTriangle, CalendarClock } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { RevisaoDrawer } from "./RevisaoDrawer";
import {
  STATUS_META,
  formatRelativeTime,
  type RevisaoStatus,
} from "./revisao-humana-types";
import {
  useRevisaoHumanaStore,
  computeVisibleItems,
  type ReviewItem,
} from "@/stores/revisaoHumanaStore";
import { useRevisaoSync } from "@/hooks/useRevisaoSync";

export function RevisaoHumanaBlock({ initialSelectedId }: { initialSelectedId?: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId || null);

  const fetchItems = useRevisaoHumanaStore((s) => s.fetchItems);
  const isLoading = useRevisaoHumanaStore((s) => s.isLoading);
  const itemsMap = useRevisaoHumanaStore((s) => s.items);
  const lastSync = useRevisaoHumanaStore((s) => s.lastSync);

  // Carrega itens do Supabase ao montar
  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Atualiza selectedId se o initialSelectedId mudar (ex: via deep link)
  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);

  // Sincronização periódica
  useRevisaoSync(true);

  // Fallback se o draftId solicitado não for encontrado após o carregamento inicial
  useEffect(() => {
    if (!isLoading && initialSelectedId && !itemsMap[initialSelectedId]) {
      toast.info("Rascunho não encontrado ou já processado.", {
        description: "Mostrando todos os rascunhos disponíveis."
      });
      setSelectedId(null);
    }
  }, [isLoading, initialSelectedId, itemsMap]);

  const visibleItems = useMemo<ReviewItem[]>(
    () => computeVisibleItems(itemsMap),
    [itemsMap],
  );


  const grouped = useMemo(() => {
    const g: Record<RevisaoStatus, ReviewItem[]> = {
      draft: [],
      ready_for_generation: [],
      generating: [],
      review: [],
      approved: [],
      scheduled: [],
      failed: [],
    };
    for (const it of visibleItems) {
      if (g[it.status]) g[it.status].push(it);
      else g.draft.push(it); // Fallback para status desconhecido
    }
    return g;
  }, [visibleItems]);

  const counts = {
    draft: grouped.draft.length,
    ready: grouped.ready_for_generation.length,
    generating: grouped.generating.length,
    review: grouped.review.length,
    approved: grouped.approved.length,
    scheduled: grouped.scheduled.length,
    failed: grouped.failed.length,
  };

  const selected: ReviewItem | null = useMemo(() => {
    if (!selectedId) return null;
    return itemsMap[selectedId] ?? null;
  }, [selectedId, itemsMap]);

  // Aba inicial: a que tem mais itens "ativos" (não finais).
  const defaultTab: RevisaoStatus = useMemo(() => {
    if (counts.draft > 0) return "draft";
    if (counts.ready > 0) return "ready_for_generation";
    if (counts.review > 0) return "review";
    if (counts.approved > 0) return "approved";
    if (counts.scheduled > 0) return "scheduled";
    return "draft";
  }, [counts]);

  return (
    <section
      id="acelera-bloco5"
      aria-label="Bloco 5 — Revisão Humana"
      className="overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/40 via-slate-950/60 to-slate-950/80 shadow-[0_0_40px_-12px_rgba(167,139,250,0.35)] backdrop-blur-sm scroll-mt-20"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-violet-500/20 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-400 via-violet-600 to-fuchsia-600 text-white shadow-[0_0_24px_-6px_rgba(167,139,250,0.7)]">
            <Tag className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-sm font-black uppercase tracking-[0.18em] text-violet-100">
                Esteira de Produção IA
              </h2>
              <span className="rounded-full border border-violet-300/40 bg-violet-500/15 px-2 py-0.5 font-mono text-[9px] font-black uppercase tracking-wider text-violet-100">
                Single Source of Truth
              </span>
              <SyncIndicator lastSync={lastSync} />
            </div>
            <p className="mt-1 max-w-xl text-xs text-white/55">
              Central única de rascunhos e criativos. Todos os seus conteúdos são migrados e unificados aqui para um fluxo sem interrupções.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <CountBadge
            icon="📝"
            label="Rascunhos"
            count={counts.draft}
            tone="border-slate-400/40 bg-slate-500/10 text-slate-200"
          />
          <CountBadge
            icon="🚀"
            label="Para Gerar"
            count={counts.ready}
            tone="border-blue-400/40 bg-blue-500/10 text-blue-200"
          />
          <CountBadge
            icon="👁️"
            label="Em Revisão"
            count={counts.review}
            tone="border-violet-400/40 bg-violet-500/10 text-violet-200"
          />
          <CountBadge
            icon="✓"
            label="Aprovados"
            count={counts.approved}
            tone="border-emerald-400/40 bg-emerald-500/10 text-emerald-200"
          />
          <CountBadge
            icon="🗓"
            label="Agendados"
            count={counts.scheduled}
            tone="border-sky-400/40 bg-sky-500/10 text-sky-200"
          />
        </div>
      </div>

      {/* Tabs + grid */}
      <div className="p-4 sm:p-5">
        <Tabs defaultValue={defaultTab} className="w-full">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg bg-slate-900/60 p-1">
            <RevisaoTab value="draft" label="Rascunhos" count={counts.draft} />
            <RevisaoTab value="ready_for_generation" label="Prontos para Gerar" count={counts.ready} />
            <RevisaoTab value="review" label="Em Revisão" count={counts.review} />
            <RevisaoTab value="approved" label="Aprovados" count={counts.approved} />
            <RevisaoTab value="scheduled" label="Agendados" count={counts.scheduled} />
          </TabsList>

          {(Object.keys(grouped) as RevisaoStatus[]).map((status) => (
            <TabsContent key={status} value={status} className="mt-4">
              {grouped[status].length === 0 ? (
                <EmptyState status={status} />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {grouped[status].map((item) => (
                    <RevisaoCard
                      key={item.id}
                      item={item}
                      onReview={() => setSelectedId(item.id)}
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>

        {/* Dica */}
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-violet-400/20 bg-violet-500/5 px-3 py-2 text-xs text-violet-200/80">
          <span className="mt-0.5">💡</span>
          <span>
            <strong className="font-semibold text-violet-100">Dica:</strong> Todos os seus rascunhos foram unificados nesta aba. Use o status <em>Pronto para Gerar</em> para disparar a IA ou continue editando manualmente com salvamento automático.
          </span>
        </div>
      </div>

      {/* Drawer de revisão */}
      <RevisaoDrawer item={selected} onClose={() => setSelectedId(null)} />
    </section>
  );
}

// --------------------------- Subcomponentes ---------------------------

function CountBadge({
  icon,
  label,
  count,
  tone,
}: {
  icon: string;
  label: string;
  count: number;
  tone: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tone}`}
    >
      <span>{icon}</span>
      <span className="tabular-nums font-bold">{count}</span>
      <span className="opacity-80">{label}</span>
    </span>
  );
}

function RevisaoTab({
  value,
  label,
  count,
}: {
  value: string;
  label: string;
  count: number;
}) {
  return (
    <TabsTrigger
      value={value}
      className="flex-1 gap-1.5 rounded-md text-xs font-semibold text-white/60 data-[state=active]:bg-violet-500/15 data-[state=active]:text-violet-100 data-[state=active]:shadow-[inset_0_0_0_1px_rgba(167,139,250,0.4)] sm:flex-none"
    >
      {label}
      <span className="rounded-full bg-white/10 px-1.5 text-[10px] font-bold tabular-nums text-white/80">
        {count}
      </span>
    </TabsTrigger>
  );
}

function SyncIndicator({ lastSync }: { lastSync: number }) {
  // Não exibe número (evita re-render visual constante); só dá feedback de "vivo".
  void lastSync;
  return (
    <span
      title="Sincronização periódica ativa (mock 5s)"
      className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200"
    >
      <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
      sync
    </span>
  );
}

function scoreToneClasses(tone: ReviewItem["scoreTone"]): {
  pill: string;
  bar: string;
} {
  switch (tone) {
    case "high":
      return {
        pill: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
        bar: "bg-emerald-400",
      };
    case "medium":
      return {
        pill: "border-amber-400/50 bg-amber-500/15 text-amber-200",
        bar: "bg-amber-400",
      };
    default:
      return {
        pill: "border-rose-400/50 bg-rose-500/15 text-rose-200",
        bar: "bg-rose-400",
      };
  }
}

function RevisaoCard({
  item,
  onReview,
}: {
  item: ReviewItem;
  onReview: () => void;
}) {
  const meta = STATUS_META[item.status];
  const hasAlerts = item.alerts.length > 0;
  const tone = scoreToneClasses(item.scoreTone);
  const ageMin = Math.max(0, Math.floor((Date.now() - item.sentAt) / 60_000));
  const isScheduled = item.lifecycle === "scheduled" && item.scheduledFor;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-900/60 transition hover:-translate-y-0.5 hover:border-violet-400/40 hover:shadow-[0_8px_24px_-12px_rgba(167,139,250,0.4)]">
      {/* Thumb */}
      <div className="relative aspect-square overflow-hidden bg-slate-800">
        <img
          src={item.thumbnail}
          alt={item.title}
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
        {/* Score */}
        <span
          title={`Score de qualidade: ${item.score}/100`}
          className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold backdrop-blur ${tone.pill}`}
        >
          <span className={`size-1.5 rounded-full ${tone.bar}`} />
          {item.score}
        </span>
        {/* Alertas */}
        {hasAlerts && (
          <span
            title={item.alerts.join(" · ")}
            className="absolute left-12 top-2 inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 shadow-md"
          >
            <AlertTriangle className="size-3" />
            {item.alerts.length}
          </span>
        )}
        {/* Status */}
        <span
          className={`absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur ${meta.chip}`}
        >
          <span className={`size-1.5 rounded-full ${meta.dot}`} />
          {meta.label}
        </span>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 className="line-clamp-1 text-sm font-bold text-white" title={item.title}>
            {item.title}
          </h3>
          <p className="text-[11px] text-white/45">{item.creativeType}</p>
        </div>

        <dl className="space-y-0.5 text-[11px] text-white/55">
          <div className="flex justify-between gap-2">
            <dt className="text-white/40">Oferta:</dt>
            <dd className="truncate font-medium text-white/70">
              {item.offer ?? <span className="italic text-white/40">não detectada</span>}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-white/40">CTA:</dt>
            <dd className="truncate font-medium text-white/70">
              {item.cta ?? <span className="italic text-white/40">ausente</span>}
            </dd>
          </div>
          {isScheduled ? (
            <div className="flex justify-between gap-2">
              <dt className="flex items-center gap-1 text-sky-300/70">
                <CalendarClock className="size-3" /> Agendado:
              </dt>
              <dd className="font-bold text-sky-200 tabular-nums">
                {new Date(item.scheduledFor!).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </dd>
            </div>
          ) : (
            <div className="flex justify-between gap-2">
              <dt className="text-white/40">Enviado há:</dt>
              <dd className="font-medium text-white/70 tabular-nums">
                {formatRelativeTime(ageMin)}
              </dd>
            </div>
          )}
        </dl>

        <Button
          size="sm"
          variant="outline"
          onClick={onReview}
          className={
            isScheduled
              ? "mt-auto w-full border-sky-400/30 bg-sky-500/10 text-sky-100 hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white"
              : "mt-auto w-full border-violet-400/30 bg-violet-500/10 text-violet-100 hover:border-violet-400/60 hover:bg-violet-500/20 hover:text-white"
          }
        >
          {isScheduled ? "Ver detalhes" : "Revisar"}
        </Button>
      </div>
    </article>
  );
}

function EmptyState({ status }: { status: RevisaoStatus }) {
  const messages: Record<RevisaoStatus, { title: string; hint: string }> = {
    draft: { title: "Nenhum rascunho", hint: "Crie novos rascunhos para começar." },
    ready_for_generation: { title: "Nenhum pronto para gerar", hint: "Revise e prepare rascunhos para geração." },
    generating: { title: "Nada sendo gerado", hint: "Jobs ativos aparecerão aqui." },
    review: { title: "Nada em revisão", hint: "Itens que precisam de ajuste aparecerão aqui." },
    approved: { title: "Nenhum aprovado", hint: "Aprove itens para agendamento." },
    scheduled: { title: "Nenhum agendado", hint: "Itens agendados aparecerão aqui." },
    failed: { title: "Nenhuma falha", hint: "Erros de processo aparecerão aqui." },
  };
  const m = messages[status];
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-white/10 bg-slate-900/40 px-4 py-10 text-center">
      <Inbox className="mb-2 size-8 text-white/30" />
      <p className="text-sm font-semibold text-white/70">{m.title}</p>
      <p className="mt-0.5 max-w-sm text-xs text-white/40">{m.hint}</p>
    </div>
  );
}
