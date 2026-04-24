/**
 * Bloco 5 — Revisão Humana.
 * UI mockada (sem backend, sem rotas, sem hooks reais ainda).
 * Posicionado no AceleraIAPanel após o Bloco 4 e antes do CTA de prompt.
 *
 * Quando o backend ligar:
 *   - substituir MOCK_REVISAO_ITEMS por dados de useDrafts() + usePendingApproval()
 *   - conectar drawer (Aprovar/Rejeitar/Regenerar/Editar) aos hooks correspondentes
 */

import { useMemo, useState } from "react";
import { Tag, Inbox, AlertTriangle } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { RevisaoDrawer } from "./RevisaoDrawer";
import {
  MOCK_REVISAO_ITEMS,
  STATUS_META,
  formatRelativeTime,
  type RevisaoItem,
  type RevisaoStatus,
} from "./revisao-humana-mock";

export function RevisaoHumanaBlock() {
  const [selected, setSelected] = useState<RevisaoItem | null>(null);

  const grouped = useMemo(() => {
    const g: Record<RevisaoStatus, RevisaoItem[]> = {
      gerado: [],
      em_revisao: [],
      pronto: [],
    };
    for (const it of MOCK_REVISAO_ITEMS) g[it.status].push(it);
    return g;
  }, []);

  const counts = {
    gerado: grouped.gerado.length,
    em_revisao: grouped.em_revisao.length,
    pronto: grouped.pronto.length,
  };

  return (
    <section
      aria-label="Bloco 5 — Revisão Humana"
      className="overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/40 via-slate-950/60 to-slate-950/80 shadow-[0_0_40px_-12px_rgba(167,139,250,0.35)] backdrop-blur-sm"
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
                Bloco 5 — Revisão Humana
              </h2>
              <span className="rounded-full border border-violet-300/40 bg-violet-500/15 px-2 py-0.5 font-mono text-[9px] font-black uppercase tracking-wider text-violet-100">
                Novo
              </span>
            </div>
            <p className="mt-1 max-w-xl text-xs text-white/55">
              Revise os conteúdos gerados antes do agendamento. Aprove, ajuste ou rejeite.
            </p>
          </div>
        </div>

        {/* Badges de contagem */}
        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <CountBadge
            icon="📦"
            label="Gerados"
            count={counts.gerado}
            tone="border-violet-400/40 bg-violet-500/10 text-violet-200"
          />
          <CountBadge
            icon="⚠"
            label="Precisam revisão"
            count={counts.em_revisao}
            tone="border-amber-400/40 bg-amber-500/10 text-amber-200"
          />
          <CountBadge
            icon="✓"
            label="Prontos"
            count={counts.pronto}
            tone="border-emerald-400/40 bg-emerald-500/10 text-emerald-200"
          />
        </div>
      </div>

      {/* Tabs + grid */}
      <div className="p-4 sm:p-5">
        <Tabs defaultValue="gerado" className="w-full">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg bg-slate-900/60 p-1">
            <RevisaoTab value="gerado" label="Gerados" count={counts.gerado} />
            <RevisaoTab value="em_revisao" label="Em Revisão" count={counts.em_revisao} />
            <RevisaoTab
              value="pronto"
              label="Prontos para Agendar"
              count={counts.pronto}
            />
          </TabsList>

          {(Object.keys(grouped) as RevisaoStatus[]).map((status) => (
            <TabsContent key={status} value={status} className="mt-4">
              {grouped[status].length === 0 ? (
                <EmptyState />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {grouped[status].map((item) => (
                    <RevisaoCard
                      key={item.id}
                      item={item}
                      onReview={() => setSelected(item)}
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
            <strong className="font-semibold text-violet-100">Dica:</strong> revise os
            conteúdos com atenção antes de aprovar para manter a qualidade da sua marca.
          </span>
        </div>
      </div>

      {/* Drawer de revisão (mock) */}
      <RevisaoDrawer item={selected} onClose={() => setSelected(null)} />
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

function RevisaoCard({
  item,
  onReview,
}: {
  item: RevisaoItem;
  onReview: () => void;
}) {
  const meta = STATUS_META[item.status];
  const hasAlerts = (item.alerts?.length ?? 0) > 0;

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
        {hasAlerts && (
          <span
            title={item.alerts!.join(" · ")}
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 shadow-md"
          >
            <AlertTriangle className="size-3" />
            {item.alerts!.length}
          </span>
        )}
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
          <p className="text-[11px] text-white/45">{item.format}</p>
        </div>

        <dl className="space-y-0.5 text-[11px] text-white/55">
          <div className="flex justify-between gap-2">
            <dt className="text-white/40">Categoria:</dt>
            <dd className="truncate font-medium text-white/70">{item.category}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-white/40">Gerado há:</dt>
            <dd className="font-medium text-white/70 tabular-nums">
              {formatRelativeTime(item.generatedMinutesAgo)}
            </dd>
          </div>
        </dl>

        <Button
          size="sm"
          variant="outline"
          onClick={onReview}
          className="mt-auto w-full border-violet-400/30 bg-violet-500/10 text-violet-100 hover:border-violet-400/60 hover:bg-violet-500/20 hover:text-white"
        >
          Revisar
        </Button>
      </div>
    </article>
  );
}

function EmptyState() {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-white/10 bg-slate-900/40 px-4 py-10 text-center">
      <Inbox className="mb-2 size-8 text-white/30" />
      <p className="text-sm font-semibold text-white/70">Nada por aqui ainda</p>
      <p className="mt-0.5 max-w-sm text-xs text-white/40">
        Quando você gerar criativos no Acelera IA, eles vão aparecer aqui para revisão.
      </p>
    </div>
  );
}
