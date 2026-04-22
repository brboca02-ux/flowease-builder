import { useMemo } from "react";
import type { Post, PostStatus } from "@/lib/agenda-api";
import { STATUS_META } from "./StatusChip";
import { Plus } from "lucide-react";

interface Props {
  monthDate: Date; // any date in target month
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
}

function buildCells(monthDate: Date, tz: string): Cell[] {
  // Build month start/end in tz
  const fmtYmd = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d); // YYYY-MM-DD

  const todayYmd = fmtYmd(new Date());
  const yearMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  }).format(monthDate);
  const [yStr, mStr] = yearMonth.split("-");
  const year = Number(yStr);
  const month = Number(mStr) - 1; // 0-based

  const firstOfMonth = new Date(Date.UTC(year, month, 1, 12));
  const lastOfMonth = new Date(Date.UTC(year, month + 1, 0, 12));

  // Find Sunday on/before firstOfMonth
  const firstDow = new Date(Date.UTC(year, month, 1, 12)).getUTCDay(); // 0=Sun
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
    });
  }
  return cells;
}

function dominantBg(statuses: PostStatus[]): string {
  if (!statuses.length) return "";
  // priority: error > publishing > posted > scheduled > sent_to_buffer > awaiting > draft > unknown
  const priority: PostStatus[] = [
    "error",
    "publishing",
    "posted",
    "scheduled",
    "sent_to_buffer",
    "awaiting_confirmation",
    "draft",
    "unknown",
  ];
  for (const p of priority) {
    if (statuses.includes(p)) {
      const c = STATUS_META[p].dot;
      return `linear-gradient(135deg, ${c}22 0%, ${c}08 60%, transparent 100%)`;
    }
  }
  return "";
}

export function MonthGrid({ monthDate, tz, posts, expandedYmd, onToggleDay, onCreate }: Props) {
  const cells = useMemo(() => buildCells(monthDate, tz), [monthDate, tz]);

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

  const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-7 gap-2 px-1 pb-2">
        {weekdayLabels.map((w) => (
          <div
            key={w}
            className="text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            {w}
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-2 px-1">
        {cells.map((cell) => {
          const dayPosts = byDay.get(cell.ymd) ?? [];
          const statuses = dayPosts.map((p) => p.status);
          const bg = dominantBg(statuses);
          const expanded = expandedYmd === cell.ymd;
          const visible = dayPosts.slice(0, 3);
          const more = dayPosts.length - visible.length;

          return (
            <button
              key={cell.ymd}
              type="button"
              onClick={() => onToggleDay(cell.ymd)}
              className={`group relative flex min-h-[110px] flex-col rounded-xl border p-2 text-left transition-all hover:shadow-md ${
                cell.inMonth ? "bg-card" : "bg-muted/30"
              } ${cell.isToday ? "border-primary shadow-[0_0_0_2px_color-mix(in_oklab,var(--primary)_30%,transparent)]" : "border-border"} ${expanded ? "ring-2 ring-primary" : ""} ${!cell.inMonth ? "opacity-50" : ""}`}
              style={bg ? { backgroundImage: bg } : undefined}
            >
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`text-sm font-bold ${cell.isToday ? "grid size-6 place-items-center rounded-full bg-primary text-primary-foreground" : "text-foreground"}`}
                >
                  {cell.date}
                </span>
                {cell.inMonth && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreate(cell.ymd);
                    }}
                    className="grid size-5 cursor-pointer place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100"
                    aria-label="Adicionar"
                  >
                    <Plus className="size-3.5" />
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-1">
                {visible.map((p) => {
                  const meta = STATUS_META[p.status];
                  const time = p.scheduled_at
                    ? new Intl.DateTimeFormat("pt-BR", {
                        timeZone: tz,
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(p.scheduled_at))
                    : "—";
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] ${meta.bg} ${meta.fg}`}
                    >
                      <span aria-hidden>{meta.emoji}</span>
                      <span className="truncate font-medium">{time}</span>
                      <span className="truncate opacity-80">
                        · {p.title || p.caption.slice(0, 18) || "Sem título"}
                      </span>
                    </div>
                  );
                })}
                {more > 0 && (
                  <div className="text-[10px] font-semibold text-muted-foreground">+{more}</div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
