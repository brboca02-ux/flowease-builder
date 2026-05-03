import { useMemo, useState, useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, Radio, RefreshCw, Sparkles } from "lucide-react";
import {
  useTrendItems,
  useConsumeTrend,
  useProfile,
  useContentProfile,
  type TrendItem,
} from "@/lib/agenda-api";
import { TrendCard } from "./TrendCard";
import { PostEditorPanel } from "./PostEditorPanel";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

type ChannelFilter = "all" | "instagram" | "facebook" | "youtube";

const CHANNEL_TABS: { id: ChannelFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "youtube", label: "YouTube" },
];

export function TrendHub() {
  const { data: trends, isLoading, refetch, isFetching } = useTrendItems();
  const { data: profile } = useProfile();
  const { data: contentProfile, isFetching: isProfileFetching } = useContentProfile();
  const [isReranking, setIsReranking] = useState(false);
  const lastFingerprintRef = useRef<string>("");

  const currentFingerprint = useMemo(() => {
    return `${contentProfile?.niche || ""}|${contentProfile?.core_offer || ""}`;
  }, [contentProfile?.niche, contentProfile?.core_offer]);

  useEffect(() => {
    if (contentProfile && lastFingerprintRef.current !== "" && lastFingerprintRef.current !== currentFingerprint) {
      setIsReranking(true);
      refetch().finally(() => {
        setTimeout(() => setIsReranking(false), 800);
      });
    }
    lastFingerprintRef.current = currentFingerprint;
  }, [currentFingerprint, contentProfile, refetch]);

  const consume = useConsumeTrend();

  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [source, setSource] = useState<string>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [prefill, setPrefill] = useState<{
    topic: string;
    postType: "feed" | "reels" | "story";
    hook: string;
    trendId: string;
  } | null>(null);

  const makeConnected = profile?.buffer_connected ?? false;
  const tz = profile?.timezone ?? "America/Sao_Paulo";

  const sources = useMemo(() => {
    const set = new Set<string>();
    trends?.forEach((t) => set.add(t.source_name));
    return ["all", ...Array.from(set).sort()];
  }, [trends]);

  const filtered = useMemo(() => {
    if (!trends) return [];
    return trends.filter((t) => {
      if (channel !== "all" && !t.channel_focus.includes(channel)) return false;
      if (source !== "all" && t.source_name !== source) return false;
      return true;
    });
  }, [trends, channel, source]);

  const stats = useMemo(() => {
    const total = trends?.length ?? 0;
    const avg = total
      ? Math.round((trends!.reduce((s, t) => s + t.dopamine_score, 0) / total) * 10) / 10
      : 0;
    const hype = trends?.filter((t) => t.dopamine_score >= 90).length ?? 0;
    return { total, avg, hype };
  }, [trends]);

  function handleTransform(t: TrendItem) {
    setPrefill({
      topic: `${t.title}${t.summary ? ` — ${t.summary}` : ""}`,
      postType: t.suggested_format,
      hook: t.hook_idea,
      trendId: t.id,
    });
    setEditorOpen(true);
  }

  function handleEditorClose(savedPostId?: string) {
    if (prefill && savedPostId) {
      void consume.mutateAsync({ trendId: prefill.trendId, postId: savedPostId });
    }
    setEditorOpen(false);
    setPrefill(null);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <TrendingUp className="size-6 text-primary" />
              Trend Hub
            </h1>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">
                Tendências capturadas pelo cérebro de inteligência. Ordenadas por potencial viral.
              </p>
              {contentProfile?.niche && (
                <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">
                  Feed ajustado para: {contentProfile.niche}
                </p>
              )}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} />
            Atualizar
          </Button>
        </header>

        {(isReranking || isProfileFetching) && (
          <div className="flex items-center gap-2 bg-indigo-50/50 dark:bg-indigo-950/20 p-2.5 rounded-lg border border-indigo-100/50 animate-in fade-in duration-300">
            <RefreshCw className="size-3 text-indigo-500 animate-spin" />
            <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
              Re-sincronizando tendências para seu novo nicho...
            </span>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Hype hoje</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.total}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Score médio</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.avg || "—"}</div>
        </Card>
        <Card
          className={cn(
            "p-3",
            stats.hype > 0 && "border-amber-400/50 bg-amber-50/40 dark:bg-amber-950/20",
          )}
        >
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">🔥 Bombas (≥90)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stats.hype}</div>
        </Card>
      </div>

      {/* Banner Make desconectado */}
      {!makeConnected && (
        <div className="flex flex-wrap items-start gap-3 rounded-lg border border-amber-400/60 bg-amber-50/60 p-3 text-sm dark:bg-amber-950/30">
          <Radio className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="font-semibold">Integração Make.com não conectada.</p>
            <p className="text-xs text-muted-foreground">
              Configure a integração antes de transformar tendências em posts agendados.
            </p>
          </div>
          <Button asChild size="sm" variant="outline">
            <button type="button">Configurar</button>
          </Button>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-md border border-input p-1">
          {CHANNEL_TABS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannel(c.id)}
              className={cn(
                "rounded px-3 py-1 text-xs font-medium transition-colors",
                channel === c.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="rounded-md border border-input bg-background px-2 py-1.5 text-xs"
        >
          {sources.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "Todas as fontes" : s}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} de {stats.total}
        </span>
      </div>

      <div className={cn(
        "transition-all duration-300",
        (isReranking || isProfileFetching) ? "opacity-40 grayscale-[0.3] scale-[0.99]" : "opacity-100"
      )}>
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-56 rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-10 text-center">
            <Sparkles className="size-10 text-muted-foreground/50" />
            <div>
              <p className="font-semibold">Nenhuma tendência capturada ainda.</p>
              <p className="text-sm text-muted-foreground">
                {trends?.length === 0
                  ? "Configure o cenário de captura no Make.com para começar a receber notícias."
                  : "Nenhuma notícia bate com os filtros selecionados."}
              </p>
            </div>
            {trends?.length === 0 && (
              <Button asChild variant="outline" size="sm">
                <button type="button">Configurar Captura de Sinais</button>
              </Button>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((t) => (
              <TrendCard
                key={t.id}
                trend={t}
                makeConnected={makeConnected}
                onTransform={handleTransform}
              />
            ))}
          </div>
        )}
      </div>

      <PostEditorPanel
        open={editorOpen}
        post={null}
        defaultTimezone={tz}
        prefill={prefill ?? undefined}
        onClose={handleEditorClose}
      />
    </div>
  );
}
