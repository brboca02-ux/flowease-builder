import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useProfile, usePostsRange, type Post } from "@/lib/agenda-api";
import {
  startOfWeekLocal,
  addDays,
  ymdInTz,
  weekDayLabel,
  weekRangeLabel,
  buildScheduledAt,
  DEFAULT_SLOTS,
} from "@/lib/timezone";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Plus, Sparkles, ListChecks, RefreshCw } from "lucide-react";
import { PostCard } from "@/components/agenda/PostCard";
import { PostEditorPanel } from "@/components/agenda/PostEditorPanel";
import { GenerateWeekDialog } from "@/components/agenda/GenerateWeekDialog";
import { BatchModeToolbar } from "@/components/agenda/BatchModeToolbar";
import { BufferConnectionBanner } from "@/components/agenda/BufferConnectionBanner";
import { useRealtimePosts } from "@/lib/agenda-api";

export const Route = createFileRoute("/agenda/")({
  component: AgendaCalendar,
});

interface SlotKey {
  ymd: string;
  hm: string;
}

function AgendaCalendar() {
  useRealtimePosts();
  const { data: profile } = useProfile();
  const tz = profile?.timezone ?? "America/Sao_Paulo";

  const [weekOffset, setWeekOffset] = useState(0);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editingSlot, setEditingSlot] = useState<SlotKey | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const weekStart = useMemo(() => {
    const today = new Date();
    const base = startOfWeekLocal(today, tz);
    return addDays(base, weekOffset * 7);
  }, [tz, weekOffset]);

  const weekEnd = useMemo(() => addDays(weekStart, 7), [weekStart]);

  const { data: posts = [], refetch } = usePostsRange(
    weekStart.toISOString(),
    weekEnd.toISOString(),
  );

  // Map slot -> posts
  const slotMap = useMemo(() => {
    const map = new Map<string, Post[]>();
    for (const p of posts) {
      if (!p.scheduled_at) continue;
      const d = new Date(p.scheduled_at);
      const ymd = ymdInTz(d, tz);
      const hm = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(d);
      const key = `${ymd}_${hm}`;
      const arr = map.get(key) ?? [];
      arr.push(p);
      map.set(key, arr);
    }
    return map;
  }, [posts, tz]);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openSlot(day: Date, hm: string) {
    if (batchMode) return;
    const ymd = ymdInTz(day, tz);
    setEditingSlot({ ymd, hm });
    setEditingPost(null);
  }

  function openPost(post: Post) {
    if (batchMode) {
      toggleSelect(post.id);
      return;
    }
    setEditingPost(post);
    setEditingSlot(null);
  }

  return (
    <div className="flex h-full flex-col">
      {profile && !profile.buffer_connected && <BufferConnectionBanner />}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setWeekOffset((w) => w - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setWeekOffset(0)}
            disabled={weekOffset === 0}
          >
            Hoje
          </Button>
          <Button variant="outline" size="sm" onClick={() => setWeekOffset((w) => w + 1)}>
            <ChevronRight className="size-4" />
          </Button>
          <span className="ml-2 text-sm font-medium">{weekRangeLabel(weekStart, tz)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={batchMode ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setBatchMode((v) => !v);
              setSelectedIds(new Set());
            }}
          >
            <ListChecks className="size-4" />
            {batchMode ? "Sair do lote" : "Modo Lote"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="size-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setGenOpen(true)}>
            <Sparkles className="size-4" />
            Gerar Semana
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingPost(null);
              setEditingSlot({
                ymd: ymdInTz(new Date(), tz),
                hm: "08:00",
              });
            }}
          >
            <Plus className="size-4" />
            Novo Post
          </Button>
        </div>
      </div>

      {batchMode && (
        <BatchModeToolbar
          selectedIds={Array.from(selectedIds)}
          onClear={() => setSelectedIds(new Set())}
          onDone={() => {
            setBatchMode(false);
            setSelectedIds(new Set());
          }}
        />
      )}

      {/* Grid */}
      <div className="flex-1 overflow-auto p-4">
        <div className="grid min-w-[900px] grid-cols-[80px_repeat(7,minmax(0,1fr))] gap-2">
          <div className="sticky top-0 z-10 bg-background" />
          {days.map((d) => {
            const isToday = ymdInTz(d, tz) === ymdInTz(new Date(), tz);
            return (
              <div
                key={d.toISOString()}
                className={`sticky top-0 z-10 rounded-md bg-background px-2 py-1 text-center ${
                  isToday ? "border border-primary/40 bg-primary/5" : ""
                }`}
              >
                <div className="text-[10px] font-bold uppercase text-muted-foreground">
                  {weekDayLabel(d, tz)}
                </div>
                <div className="text-sm font-semibold">{ymdInTz(d, tz).slice(8, 10)}</div>
              </div>
            );
          })}

          {DEFAULT_SLOTS.map((hm) => (
            <SlotRow
              key={hm}
              hm={hm}
              days={days}
              tz={tz}
              slotMap={slotMap}
              onSlot={openSlot}
              onPost={openPost}
              batchMode={batchMode}
              selectedIds={selectedIds}
            />
          ))}
        </div>
      </div>

      {/* Editor */}
      <PostEditorPanel
        open={!!editingPost || !!editingSlot}
        post={editingPost}
        defaultScheduledAt={
          editingSlot
            ? buildScheduledAt(editingSlot.ymd, editingSlot.hm, tz)
            : undefined
        }
        defaultTimezone={tz}
        onClose={() => {
          setEditingPost(null);
          setEditingSlot(null);
        }}
      />

      <GenerateWeekDialog
        open={genOpen}
        onOpenChange={setGenOpen}
        weekStart={weekStart}
        tz={tz}
      />
    </div>
  );
}

function SlotRow({
  hm,
  days,
  tz,
  slotMap,
  onSlot,
  onPost,
  batchMode,
  selectedIds,
}: {
  hm: string;
  days: Date[];
  tz: string;
  slotMap: Map<string, Post[]>;
  onSlot: (day: Date, hm: string) => void;
  onPost: (post: Post) => void;
  batchMode: boolean;
  selectedIds: Set<string>;
}) {
  return (
    <>
      <div className="flex items-center justify-end pr-2 text-xs font-semibold text-muted-foreground">
        {hm}
      </div>
      {days.map((d) => {
        const ymd = ymdInTz(d, tz);
        const key = `${ymd}_${hm}`;
        const items = slotMap.get(key) ?? [];
        return (
          <div key={key} className="min-h-[120px]">
            {items.length === 0 ? (
              <button
                type="button"
                onClick={() => onSlot(d, hm)}
                className="grid h-full min-h-[120px] w-full place-items-center rounded-md border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent/40"
                aria-label={`Adicionar post em ${ymd} às ${hm}`}
              >
                <Plus className="size-5" />
              </button>
            ) : (
              <div className="space-y-2">
                {items.map((p) => (
                  <PostCard
                    key={p.id}
                    post={p}
                    tz={tz}
                    onClick={() => onPost(p)}
                    batchMode={batchMode}
                    selected={selectedIds.has(p.id)}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
