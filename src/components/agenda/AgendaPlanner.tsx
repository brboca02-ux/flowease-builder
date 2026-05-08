import { useMemo, useState, useEffect, useRef } from "react";
import { useNavigate, useSearch, useLocation } from "@tanstack/react-router";
import { 
  sanitizeAgendaParams, 
  getAgendaSearchKey, 
  getRawAgendaSearchKey, 
  type AgendaSearch 
} from "@/lib/agenda-search";
import { useProfile, usePostsRange, useRealtimePosts, type Post } from "@/lib/agenda-api";
import { ymdInTz, buildScheduledAt } from "@/lib/timezone";
import { Button } from "@/components/ui/button";
 import { ChevronLeft, ChevronRight, Plus, Sparkles, Lock } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { useIsNavigating } from "@/hooks/use-is-navigating";
import { MonthGrid } from "./MonthGrid";
import { DayTimeline } from "./DayTimeline";
import { PostDetailPanel } from "./PostDetailPanel";
import { SidebarNotes } from "./SidebarNotes";
import { GenerateWeekDialog } from "./GenerateWeekDialog";
import { BufferConnectionBanner } from "./BufferConnectionBanner";
import { WebhookHealthBanner } from "./WebhookHealthBanner";

function startOfMonth(d: Date): Date {
  const x = new Date(d);
  x.setUTCDate(1);
  x.setUTCHours(12, 0, 0, 0);
  return x;
}

function endOfMonth(d: Date): Date {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + 1, 0);
  x.setUTCHours(23, 59, 59, 999);
  return x;
}

function addMonths(d: Date, n: number): Date {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x;
}

const MONTH_LABEL = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

export function AgendaPlanner() {
  useRealtimePosts();
  const { data: profile } = useProfile();
  const tz = profile?.timezone ?? "America/Sao_Paulo";

  // TanStack Search (already validated by validateSearch in the route)
  // But we use location to detect and clean the URL in the browser bar
  const location = useLocation();
  const navigate = useNavigate({ from: "/agenda/" });
  const isNavigating = useIsNavigating();

  // 1. Detect if the REAL URL needs cleaning
  const rawSearch = location.search as Record<string, unknown>;
  const rawKey = getRawAgendaSearchKey(rawSearch);

  const sanitized = useMemo(
    () => sanitizeAgendaParams(rawSearch, { source: "url" }),
    [rawKey]
  );

  const { month, year, mode } = sanitized.search;
  const safeKey = getAgendaSearchKey(sanitized.search);
  const lastReplacedKey = useRef<string | null>(null);

  // 2. Auto-correct the browser URL if it was sanitized
  useEffect(() => {
    if (!sanitized.wasSanitized) return;
    if (lastReplacedKey.current === safeKey) return;

    lastReplacedKey.current = safeKey;
    console.log("[agenda-fix] URL needs cleaning, reasons:", sanitized.reasons);
    
    void navigate({
      to: "/agenda",
      search: sanitized.search,
      replace: true,
    });
  }, [sanitized.wasSanitized, safeKey, navigate, sanitized.reasons]);

  // 3. Harden the cursor (never 1970)
  const cursor = useMemo(() => {
    if (!Number.isFinite(year) || !Number.isFinite(month)) {
      const today = new Date();
      return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1, 12));
    }
    return new Date(Date.UTC(year, month, 1, 12));
  }, [year, month]);

  const goMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, month + delta, 1, 12));
    void navigate({
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        year: next.getUTCFullYear(),
        month: next.getUTCMonth(),
      }),
    });
  };

  const goToday = () => {
    const today = new Date();
    void navigate({
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        year: today.getFullYear(),
        month: today.getMonth(),
      }),
    });
  };

  const [expandedYmd, setExpandedYmd] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [createSlot, setCreateSlot] = useState<{ ymd: string; hm: string } | null>(null);
   const [genOpen, setGenOpen] = useState(mode === 'generate_week');

  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);

  // Pad query range to cover full visible grid (~6 weeks)
  const queryStart = new Date(monthStart);
  queryStart.setUTCDate(queryStart.getUTCDate() - 7);
  const queryEnd = new Date(monthEnd);
  queryEnd.setUTCDate(queryEnd.getUTCDate() + 7);

  const { data: posts = [] } = usePostsRange(queryStart.toISOString(), queryEnd.toISOString());

  const stats = useMemo(() => {
    const monthPosts = posts.filter((p) => {
      const ref = p.scheduled_at ?? p.created_at;
      const d = new Date(ref);
      return d >= monthStart && d <= monthEnd;
    });
    return {
      drafts: monthPosts.filter((p) => p.status === "draft").length,
      scheduled: monthPosts.filter((p) => p.status === "scheduled").length,
      posted: monthPosts.filter((p) => p.status === "posted").length,
      errors: monthPosts.filter((p) => p.status === "error").length,
    };
  }, [posts, monthStart, monthEnd]);

  const dayPosts = useMemo(() => {
    if (!expandedYmd) return [];
    return posts.filter((p) => {
      const ref = p.scheduled_at ?? p.created_at;
      const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(ref));
      return ymd === expandedYmd;
    });
  }, [posts, expandedYmd, tz]);

  const todayYmd = ymdInTz(new Date(), tz);
  const isToday =
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit" }).format(
      cursor,
    ) ===
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit" }).format(
      new Date(),
    );

  const monthLabel = MONTH_LABEL.format(cursor);
  const capitalized = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

   useEffect(() => {
     if (mode === 'generate_week') setGenOpen(true);
     if (mode === 'create') {
       setEditingPost(null);
       setCreateSlot({ ymd: todayYmd, hm: "08:00" });
     }
   }, [mode, todayYmd]);
 
   return (
     <div className="flex h-full overflow-hidden bg-background">
       <div className="hidden lg:block">
        <SidebarNotes stats={stats} />
      </div>

      <div className="flex flex-1 flex-col overflow-hidden">
        <WebhookHealthBanner />
        <BufferConnectionBanner />

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goMonth(-1)}
              disabled={isNavigating}
              aria-label="Mês anterior"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={goToday}
              disabled={isToday || isNavigating}
            >
              Hoje
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => goMonth(1)}
              disabled={isNavigating}
              aria-label="Próximo mês"
            >
              <ChevronRight className="size-4" />
            </Button>
            <h1 className="ml-2 text-lg font-bold capitalize">{capitalized}</h1>
          </div>
           <div className="flex items-center gap-2">
            <AccessControl mode="disable" intentType="generate_week_strategic">
              <Button variant="outline" size="sm" onClick={() => setGenOpen(true)}>
                <Sparkles className="size-4" />
                Gerar com IA
              </Button>
            </AccessControl>
            
            <AccessControl mode="disable" intentType="generate_ia_post">
              <Button
                size="sm"
                onClick={() => {
                  setEditingPost(null);
                  setCreateSlot({ ymd: todayYmd, hm: "08:00" });
                }}
              >
                <Plus className="size-4" />
                Novo post
              </Button>
            </AccessControl>
           </div>
        </div>

        {/* Day timeline (when a day is expanded) */}
        {expandedYmd && (
          <DayTimeline
            ymd={expandedYmd}
            tz={tz}
            posts={dayPosts}
            onPostClick={(p) => {
              setEditingPost(p);
              setCreateSlot(null);
            }}
            onCreate={() => {
              setEditingPost(null);
              setCreateSlot({ ymd: expandedYmd, hm: "08:00" });
            }}
          />
        )}

        {/* Month grid */}
        <div className="flex-1 overflow-auto p-3">
          <MonthGrid
            monthDate={cursor}
            tz={tz}
            posts={posts}
            expandedYmd={expandedYmd}
            onToggleDay={(ymd) => setExpandedYmd((cur) => (cur === ymd ? null : ymd))}
            onCreate={(ymd) => {
              setEditingPost(null);
              setCreateSlot({ ymd, hm: "08:00" });
            }}
          />
        </div>
      </div>

      <PostDetailPanel
        open={!!editingPost || !!createSlot}
        post={editingPost}
        defaultScheduledAt={
          createSlot ? buildScheduledAt(createSlot.ymd, createSlot.hm, tz) : undefined
        }
        defaultTimezone={tz}
        onClose={() => {
          setEditingPost(null);
          setCreateSlot(null);
        }}
      />

      <GenerateWeekDialog open={genOpen} onOpenChange={setGenOpen} weekStart={cursor} tz={tz} />
    </div>
  );
}
