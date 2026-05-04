/**
 * MonthGrid v2 — "Mesa de Operações Mensal" DSV
 *
 * Substitui a versão simples por um grid premium com:
 * - Thumbnails (lazy via IntersectionObserver) das imagens dos posts
 * - Drag-and-drop entre dias (mantém o horário, troca só a data)
 * - Quick preview ao hover (Instagram mockup compacto)
 * - Indicadores de status: 🔵 azul=agendado, 🟢 verde=publicado, 🔴 vermelho=erro
 * - Quota diária (posts_per_day do Auto-Pilot) com aviso de override
 * - Estética DSV: borda dourada, fundo azul marinho profundo, glassmorphism
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useAutoPilotConfig,
  useUpdatePost,
  type Post,
  type PostStatus,
} from "@/lib/agenda-api";
import { STATUS_META } from "./StatusChip";
import { Plus, AlertTriangle, ImageOff, Minus, Sparkles } from "lucide-react";
import { toast } from "sonner";

 /** Horários Estratégicos — horários de alta conversão (HH:MM). */
 const GOLDEN_SLOTS = ["08:00", "12:15", "18:30"] as const;
/** Janela de magnetismo: se HH:MM estiver a ≤ N min de um Golden Slot, "snap" para ele. */
const GOLDEN_MAGNET_MINUTES = 12;
/** Intervalo mínimo entre dois posts no mesmo dia para evitar canibalização (min). */
const CANNIBAL_THRESHOLD_MINUTES = 240;

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}
function minutesToHm(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
function nearestGolden(hm: string): string | null {
  const target = hmToMinutes(hm);
  let best: { slot: string; diff: number } | null = null;
  for (const slot of GOLDEN_SLOTS) {
    const diff = Math.abs(hmToMinutes(slot) - target);
    if (!best || diff < best.diff) best = { slot, diff };
  }
  return best && best.diff <= GOLDEN_MAGNET_MINUTES ? best.slot : null;
}
function isGoldenSlot(hm: string): boolean {
  return GOLDEN_SLOTS.includes(hm as (typeof GOLDEN_SLOTS)[number]);
}

interface Props {
  monthDate: Date;
  tz: string;
  posts: Post[];
  expandedYmd: string | null;
  onToggleDay: (ymd: string) => void;
  onCreate: (ymd: string) => void;
}

interface Cell {
  ymd: string;
  date: number;
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
}

/** Status dot color (canon: azul=agendado, verde=publicado, vermelho=erro). */
function statusColor(status: PostStatus): string {
  switch (status) {
    case "scheduled":
    case "in_transit":
    case "publishing":
    case "sent_to_buffer":
    case "awaiting_confirmation":
       return "#3b82f6"; // azul agendado
    case "posted":
      return "#10b981"; // verde
    case "error":
    case "unknown":
      return "#ef4444"; // vermelho
    default:
      return "#a1a1aa"; // draft
  }
}

function buildCells(monthDate: Date, tz: string): Cell[] {
  const fmtYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
  const todayYmd = fmtYmd(new Date());
  const yearMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  }).format(monthDate);
  const [yStr, mStr] = yearMonth.split("-");
  const year = Number(yStr);
  const month = Number(mStr) - 1;

  const firstOfMonth = new Date(Date.UTC(year, month, 1, 12));
  const lastOfMonth = new Date(Date.UTC(year, month + 1, 0, 12));
  const firstDow = firstOfMonth.getUTCDay();
  const start = new Date(firstOfMonth);
  start.setUTCDate(start.getUTCDate() - firstDow);

  const cells: Cell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const ymd = fmtYmd(d);
    const inMonth = d >= firstOfMonth && d <= lastOfMonth;
    cells.push({
      ymd,
      date: Number(ymd.slice(8, 10)),
      inMonth,
      isToday: ymd === todayYmd,
      isPast: ymd < todayYmd,
    });
  }
  return cells;
}

export function MonthGrid({
  monthDate,
  tz,
  posts,
  expandedYmd,
  onToggleDay,
  onCreate,
}: Props) {
  const cells = useMemo(() => buildCells(monthDate, tz), [monthDate, tz]);
  const { data: autoPilot } = useAutoPilotConfig();
  const quota = autoPilot?.posts_per_day ?? 3;
  const updatePost = useUpdatePost();

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverYmd, setHoverYmd] = useState<string | null>(null);
  const [recentlyMovedId, setRecentlyMovedId] = useState<string | null>(null);
  const [overrideAsk, setOverrideAsk] = useState<{
    postId: string;
    targetYmd: string;
    sourceYmd: string;
    currentScheduled: string;
    dayCount: number;
  } | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, Post[]>();
    for (const p of posts) {
      const ref = p.scheduled_at ?? p.created_at;
      if (!ref) continue;
      const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(ref));
      const arr = map.get(ymd) ?? [];
      arr.push(p);
      map.set(ymd, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => {
        const at = a.scheduled_at ?? a.created_at;
        const bt = b.scheduled_at ?? b.created_at;
        return new Date(at).getTime() - new Date(bt).getTime();
      });
    }
    return map;
  }, [posts, tz]);

  /** Conjunto de chaves "YYYY-MM-DDTHH:MM" que têm 2+ posts no mesmo minuto. */
  const conflictMinutes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      if (!p.scheduled_at) continue;
      const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
        new Date(p.scheduled_at),
      );
      const hm = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(p.scheduled_at));
      const key = `${ymd}T${hm}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([k]) => k));
  }, [posts, tz]);

  /** Dias que contêm pelo menos um conflito de minuto. */
  const conflictDays = useMemo(() => {
    const days = new Set<string>();
    for (const key of conflictMinutes) days.add(key.slice(0, 10));
    return days;
  }, [conflictMinutes]);

  /**
   * Move um post mantendo o horário (HH:MM) e trocando o dia, OU aplicando
   * um novo HH:MM (usado por ±30min e snap aos Slots de Ouro).
   * Reconstrói o instante UTC respeitando o offset do timezone (cobre DST).
   */
  async function movePost(post: Post, targetYmd: string, overrideHm?: string) {
    if (!post.scheduled_at && !overrideHm) {
      toast.error("Post sem data agendada — defina um horário primeiro.");
      return;
    }
    const sourceDate = post.scheduled_at ? new Date(post.scheduled_at) : new Date();
    const originalHm = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(sourceDate);

    let hm = overrideHm ?? originalHm;

    // ✨ Magnetismo Slots de Ouro (apenas em drag entre dias, não em ±30min)
    let snapped = false;
    if (!overrideHm) {
      const snap = nearestGolden(hm);
      if (snap && snap !== hm) {
        hm = snap;
        snapped = true;
      }
    }

    const naive = `${targetYmd}T${hm}:00`;
    const guess = new Date(`${naive}Z`);
    const offsetCheck = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(guess);
    const parts: Record<string, string> = {};
    for (const p of offsetCheck) if (p.type !== "literal") parts[p.type] = p.value;
    const seenAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    );
    const offsetMs = seenAsUtc - guess.getTime();
    const finalUtc = new Date(guess.getTime() - offsetMs);

    try {
      await updatePost.mutateAsync({
        id: post.id,
        patch: { scheduled_at: finalUtc.toISOString() },
      });
      // Anima o card destino por ~700ms
      setRecentlyMovedId(post.id);
      window.setTimeout(() => setRecentlyMovedId((cur) => (cur === post.id ? null : cur)), 800);

       if (snapped) {
         toast.success(`✨ Snap em Horário Estratégico — ${hm}`, {
           description: `Movido para ${targetYmd}. Horário de alta conversão.`,
         });
       } else {
        toast.success(`Movido para ${targetYmd} às ${hm}`, {
          description: "Banco de dados e Vigia sincronizados.",
        });
      }
    } catch (e) {
      toast.error("Falha ao mover post", {
        description: e instanceof Error ? e.message : "Erro desconhecido",
      });
    }
  }

  /**
   * Calcula a chave de minuto (ISO "YYYY-MM-DDTHH:MM") que o post terá
   * caso seja movido para targetYmd, mantendo o horário original.
   */
  function projectedMinuteKey(post: Post, targetYmd: string): string | null {
    if (!post.scheduled_at) return null;
    const hm = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(post.scheduled_at));
    return `${targetYmd}T${hm}`;
  }

  function handleDrop(targetYmd: string, postId: string, sourceYmd: string) {
    setHoverYmd(null);
    setDraggingId(null);
    if (targetYmd === sourceYmd) return;
    const post = posts.find((p) => p.id === postId);
    if (!post) return;

    // 🔒 TRAVA DE CONFLITO POR MINUTO — bloqueia se já existir post no mesmo minuto
    const projectedKey = projectedMinuteKey(post, targetYmd);
    if (projectedKey) {
      const existingDay = byDay.get(targetYmd) ?? [];
      const conflict = existingDay.find((p) => {
        if (p.id === post.id || !p.scheduled_at) return false;
        const otherKey = `${targetYmd}T${new Intl.DateTimeFormat("en-GB", {
          timeZone: tz,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(p.scheduled_at))}`;
        return otherKey === projectedKey;
      });
      if (conflict) {
        const hm = projectedKey.slice(11);
        toast.error(`Conflito de horário: ${hm} já tem outro post`, {
          description: `"${conflict.title || conflict.caption.slice(0, 40) || "Sem título"}" ocupa este minuto. Escolha outro horário.`,
        });
        return;
      }
    }

    const existing = byDay.get(targetYmd) ?? [];
    if (existing.length >= quota) {
      // override: avisa mas permite (decisão do usuário)
      setOverrideAsk({
        postId,
        targetYmd,
        sourceYmd,
        currentScheduled: post.scheduled_at ?? "",
        dayCount: existing.length,
      });
      return;
    }
    void movePost(post, targetYmd);
  }

  /**
   * Ajuste fino ±N minutos no mesmo dia. Bloqueia se houver conflito de minuto
   * e avisa (sem bloquear) se houver canibalização (<4h).
   */
  function shiftMinutes(post: Post, deltaMin: number) {
    if (!post.scheduled_at) {
      toast.error("Post sem horário — abra o editor para definir.");
      return;
    }
    const sourceDate = new Date(post.scheduled_at);
    const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(sourceDate);
    const currentHm = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(sourceDate);
    const newMin = hmToMinutes(currentHm) + deltaMin;
    if (newMin < 0 || newMin >= 1440) {
      toast.error("Horário fora do dia — use drag-and-drop para outra data.");
      return;
    }
    const newHm = minutesToHm(newMin);

    const sameDay = byDay.get(ymd) ?? [];
    const clash = sameDay.find((p) => {
      if (p.id === post.id || !p.scheduled_at) return false;
      const otherHm = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(p.scheduled_at));
      return otherHm === newHm;
    });
    if (clash) {
      toast.error(`Conflito: ${newHm} já tem outro post`, {
        description: `"${clash.title || clash.caption.slice(0, 40) || "Sem título"}" ocupa este minuto.`,
      });
      return;
    }

    const tooClose = sameDay.find((p) => {
      if (p.id === post.id || !p.scheduled_at) return false;
      const otherMin = hmToMinutes(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: tz,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(p.scheduled_at)),
      );
      const diff = Math.abs(otherMin - newMin);
      return diff > 0 && diff < CANNIBAL_THRESHOLD_MINUTES;
    });
    if (tooClose) {
      toast.warning("Aviso de canibalização: posts a menos de 4h", {
        description: `"${tooClose.title || "Outro post"}" está perto. Movimento aplicado mesmo assim.`,
      });
    }

    void movePost(post, ymd, newHm);
  }

  const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return (
    <div className="flex h-full flex-col">
      {/* Legend */}
      <div className="mb-2 flex flex-wrap items-center gap-3 px-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: "#3b82f6" }} />
          Agendado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: "#10b981" }} />
          Publicado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: "#ef4444" }} />
          Erro
        </span>
         <span
           className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-gradient-to-r from-amber-400/10 to-transparent px-2 py-0.5 text-[10px] font-semibold text-amber-700"
           title="Horários Estratégicos — alta conversão com magnetismo no drag-and-drop"
         >
           <Sparkles className="size-3" />
           Estratégicos: {GOLDEN_SLOTS.join(" • ")}
         </span>
        <span className="ml-auto rounded-full border border-amber-400/40 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
          Quota Auto-Pilot: {quota}/dia
        </span>
      </div>

      <div className="grid grid-cols-7 gap-2 px-1 pb-2">
        {weekdayLabels.map((w) => (
          <div
            key={w}
            className="text-center text-[11px] font-bold uppercase tracking-wider text-amber-600/80"
          >
            {w}
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-2 px-1">
        {cells.map((cell) => {
          const dayPosts = byDay.get(cell.ymd) ?? [];
          const expanded = expandedYmd === cell.ymd;
          const isOverQuota = dayPosts.length > quota;
          const isFull = dayPosts.length >= quota;
          const isHovered = hoverYmd === cell.ymd && draggingId !== null;
          const hasConflict = conflictDays.has(cell.ymd);

          return (
            <div
              key={cell.ymd}
              onDragOver={(e) => {
                if (draggingId) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (hoverYmd !== cell.ymd) setHoverYmd(cell.ymd);
                }
              }}
              onDragLeave={() => {
                if (hoverYmd === cell.ymd) setHoverYmd(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const postId = e.dataTransfer.getData("text/post-id");
                const sourceYmd = e.dataTransfer.getData("text/source-ymd");
                if (postId) handleDrop(cell.ymd, postId, sourceYmd);
              }}
              className={[
                "group relative flex min-h-[120px] flex-col rounded-xl border p-2 text-left transition-all",
                cell.inMonth
                  ? "bg-gradient-to-b from-[#0b1d3d]/95 to-[#0b1d3d]/85 text-white"
                  : "bg-[#0b1d3d]/30 text-white/40",
                cell.isToday
                  ? "border-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.5),0_8px_24px_-12px_rgba(251,191,36,0.45)]"
                  : "border-amber-400/15",
                expanded ? "ring-2 ring-amber-400" : "",
                isHovered ? "scale-[1.02] border-amber-400 ring-2 ring-amber-300" : "",
                isOverQuota ? "border-red-400/60" : "",
                hasConflict ? "border-red-500 ring-1 ring-red-500/40" : "",
                cell.isPast ? "opacity-70" : "",
              ].join(" ")}
            >
              {/* Header */}
              <div className="mb-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onToggleDay(cell.ymd)}
                  className={[
                    "text-sm font-bold transition-colors",
                    cell.isToday
                      ? "grid size-6 place-items-center rounded-full bg-amber-400 text-[#0b1d3d]"
                      : "text-white hover:text-amber-300",
                  ].join(" ")}
                >
                  {cell.date}
                </button>
                <div className="flex items-center gap-1">
                  {hasConflict && (
                    <span
                      className="flex items-center gap-0.5 rounded-full border border-red-500 bg-red-500/20 px-1.5 py-0.5 text-[9px] font-bold text-red-200"
                      title="Dois ou mais posts agendados para o mesmo minuto"
                    >
                      <AlertTriangle className="size-2.5" />
                      Conflito
                    </span>
                  )}
                  {dayPosts.length > 0 && (
                    <span
                      className={[
                        "rounded-full border px-1.5 py-0.5 text-[9px] font-bold",
                        isOverQuota
                          ? "border-red-400 bg-red-500/20 text-red-200"
                          : isFull
                            ? "border-amber-400 bg-amber-400/20 text-amber-200"
                            : "border-white/20 bg-white/5 text-white/70",
                      ].join(" ")}
                      title={`${dayPosts.length} de ${quota} posts (quota Auto-Pilot)`}
                    >
                      {dayPosts.length}/{quota}
                    </span>
                  )}
                  {cell.inMonth && !cell.isPast && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreate(cell.ymd);
                      }}
                      className="grid size-5 cursor-pointer place-items-center rounded-md text-white/50 opacity-0 transition-all hover:bg-amber-400/20 hover:text-amber-300 group-hover:opacity-100"
                      aria-label="Adicionar post neste dia"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Posts list */}
              <div className="flex flex-1 flex-col gap-1 overflow-hidden">
                {dayPosts.slice(0, 3).map((p) => {
                  const pHm = p.scheduled_at
                    ? new Intl.DateTimeFormat("en-GB", {
                        timeZone: tz,
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }).format(new Date(p.scheduled_at))
                    : null;
                  const inConflict = pHm
                    ? conflictMinutes.has(`${cell.ymd}T${pHm}`)
                    : false;
                  return (
                    <PostChip
                      key={p.id}
                      post={p}
                      tz={tz}
                      sourceYmd={cell.ymd}
                      inConflict={inConflict}
                      isGolden={pHm ? isGoldenSlot(pHm) : false}
                      isRecentlyMoved={recentlyMovedId === p.id}
                      onDragStart={() => setDraggingId(p.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setHoverYmd(null);
                      }}
                      onShift={(delta) => shiftMinutes(p, delta)}
                      onClick={() => onToggleDay(cell.ymd)}
                    />
                  );
                })}
                {dayPosts.length > 3 && (
                  <button
                    type="button"
                    onClick={() => onToggleDay(cell.ymd)}
                    className="text-[10px] font-semibold text-amber-300/80 hover:text-amber-300"
                  >
                    + {dayPosts.length - 3} mais
                  </button>
                )}
              </div>

              {/* Drop hint overlay */}
              {isHovered && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-amber-400/10 backdrop-blur-[1px]">
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-[#0b1d3d]">
                    Soltar aqui
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quota override dialog */}
      <AlertDialog
        open={!!overrideAsk}
        onOpenChange={(o) => {
          if (!o) setOverrideAsk(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-amber-500" />
              Dia já tem {overrideAsk?.dayCount} de {quota} posts
            </AlertDialogTitle>
            <AlertDialogDescription>
              A quota diária do Auto-Pilot foi atingida. Mover este post para{" "}
              <strong>{overrideAsk?.targetYmd}</strong> vai exceder o limite. Confirmar mesmo
              assim?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!overrideAsk) return;
                const post = posts.find((p) => p.id === overrideAsk.postId);
                if (post) void movePost(post, overrideAsk.targetYmd);
                setOverrideAsk(null);
              }}
            >
              Mover assim mesmo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// =================== PostChip (draggable + hover preview) ===================

interface ChipProps {
  post: Post;
  tz: string;
  sourceYmd: string;
  inConflict?: boolean;
  isGolden?: boolean;
  isRecentlyMoved?: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onShift: (deltaMin: number) => void;
  onClick: () => void;
}

function PostChip({
  post,
  tz,
  sourceYmd,
  inConflict = false,
  isGolden = false,
  isRecentlyMoved = false,
  onDragStart,
  onDragEnd,
  onShift,
  onClick,
}: ChipProps) {
  const time = post.scheduled_at
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(post.scheduled_at))
    : "—";

  const color = statusColor(post.status);
  const meta = STATUS_META[post.status];
  const title = post.title || post.caption.slice(0, 40) || "Sem título";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <div
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("text/post-id", post.id);
            e.dataTransfer.setData("text/source-ymd", sourceYmd);
            e.dataTransfer.effectAllowed = "move";
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className={[
            "group/chip relative flex cursor-grab items-center gap-1.5 rounded-md border px-1.5 py-1 text-[10px] text-white/90 backdrop-blur-sm transition-all duration-300 ease-out hover:bg-white/10 active:cursor-grabbing",
            post.status === "draft"
              ? "border-dashed border-white/40 bg-white/[0.03] opacity-80 hover:border-white/60 hover:opacity-100"
              : inConflict
                ? "border-red-500/80 bg-red-500/15 hover:border-red-400"
                : isGolden
                  ? "border-amber-400/70 bg-gradient-to-r from-amber-400/10 via-amber-300/5 to-transparent shadow-[0_0_10px_rgba(201,168,76,0.25)] hover:border-amber-300"
                  : "border-white/10 bg-white/5 hover:border-amber-400/40",
            isRecentlyMoved &&
              "scale-[1.04] border-amber-300 shadow-[0_0_18px_rgba(201,168,76,0.55)] ring-2 ring-amber-300/60",
          ].join(" ")}
          title={
            post.status === "draft"
              ? `📝 Rascunho — não será publicado • ${title}`
              : inConflict
                ? `⚠ Conflito: outro post agendado para ${time}`
                : isGolden
                  ? `✨ Slot de Ouro DSV — ${time} • ${title}`
                  : `${meta.label} • ${time} • ${title}`
          }
        >
          <LazyThumb url={post.media_url} />
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ background: color, boxShadow: `0 0 6px ${color}` }}
          />
          {isGolden && (
            <Sparkles
              className="size-2.5 shrink-0 text-amber-300"
              aria-label="Slot de Ouro"
            />
          )}
          <span className="shrink-0 font-semibold">{time}</span>
          <span className="truncate text-white/70">{title}</span>

          {/* Botões ±30min — só aparecem no hover, evitam ruído visual */}
          <div className="ml-auto flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/chip:opacity-100">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onShift(-30);
              }}
              className="grid size-4 place-items-center rounded text-white/60 hover:bg-amber-400/20 hover:text-amber-300"
              title="Adiantar 30 min"
              aria-label="Adiantar 30 minutos"
            >
              <Minus className="size-2.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onShift(30);
              }}
              className="grid size-4 place-items-center rounded text-white/60 hover:bg-amber-400/20 hover:text-amber-300"
              title="Atrasar 30 min"
              aria-label="Atrasar 30 minutos"
            >
              <Plus className="size-2.5" />
            </button>
          </div>
        </div>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        className="w-[280px] border-amber-400/30 bg-[#0b1d3d] p-0 text-white"
      >
        <PostQuickPreview post={post} time={time} />
      </PopoverContent>
    </Popover>
  );
}

// =================== Lazy thumbnail (IntersectionObserver) ===================

function LazyThumb({ url }: { url: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!url) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setVisible(true);
            io.disconnect();
            break;
          }
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [url]);

  return (
    <div
      ref={ref}
      className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-sm bg-white/10"
    >
      {url && visible ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      ) : url ? null : (
        <ImageOff className="size-3 text-white/30" />
      )}
    </div>
  );
}

// =================== Quick preview (Instagram-like, compact) ===================

function PostQuickPreview({ post, time }: { post: Post; time: string }) {
  const meta = STATUS_META[post.status];
  return (
    <div className="overflow-hidden rounded-md">
      <div className="flex items-center justify-between gap-2 border-b border-amber-400/20 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <span
            className="size-2 rounded-full"
            style={{ background: statusColor(post.status), boxShadow: `0 0 8px ${statusColor(post.status)}` }}
          />
          <span className="text-[11px] font-semibold">{meta.label}</span>
        </div>
        <span className="text-[10px] text-amber-300">{time}</span>
      </div>
      <div className="aspect-square w-full bg-white/5">
        {post.media_url ? (
          <img
            src={post.media_url}
            alt="Preview"
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center text-white/30">
            <div className="text-center">
              <ImageOff className="mx-auto mb-1 size-6" />
              <p className="text-[10px]">Sem imagem</p>
            </div>
          </div>
        )}
      </div>
      <div className="space-y-1 px-3 py-2">
        {post.title && <p className="text-xs font-semibold">{post.title}</p>}
        <p className="line-clamp-3 text-[11px] text-white/80">
          {post.caption || <span className="italic text-white/40">Sem legenda</span>}
        </p>
        {post.hashtags?.length > 0 && (
          <p className="line-clamp-1 text-[10px] text-amber-300/80">
            {post.hashtags.slice(0, 5).join(" ")}
            {post.hashtags.length > 5 && " …"}
          </p>
        )}
      </div>
    </div>
  );
}
