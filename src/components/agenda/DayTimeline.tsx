import type { Post } from "@/lib/agenda-api";
import { STATUS_META, statusDot } from "./StatusChip";
import { Plus, Clock } from "lucide-react";

interface Props {
  ymd: string;
  tz: string;
  posts: Post[];
  onPostClick: (post: Post) => void;
  onCreate: () => void;
}

function formatYmd(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}

export function DayTimeline({ ymd, tz, posts, onPostClick, onCreate }: Props) {
  const sorted = [...posts].sort((a, b) => {
    const at = a.scheduled_at ?? a.created_at;
    const bt = b.scheduled_at ?? b.created_at;
    return new Date(at).getTime() - new Date(bt).getTime();
  });

  return (
    <div className="border-y border-border bg-gradient-to-b from-primary/5 to-transparent px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold capitalize">
          <Clock className="size-4 text-primary" />
          {formatYmd(ymd)}
        </h3>
        <button
          type="button"
          onClick={onCreate}
          className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90"
        >
          <Plus className="size-3.5" />
          Novo post
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="flex items-center justify-center rounded-xl border-2 border-dashed border-border bg-card py-6 text-sm text-muted-foreground">
          Nenhum post para este dia. Clique em "Novo post" para começar.
        </div>
      ) : (
        <div className="relative">
          <div className="absolute left-0 right-0 top-[34px] h-0.5 bg-gradient-to-r from-primary/40 via-border to-primary/40" />
          <div className="flex gap-3 overflow-x-auto pb-2">
            {sorted.map((post) => {
              const meta = STATUS_META[post.status];
              const time = post.scheduled_at
                ? new Intl.DateTimeFormat("pt-BR", {
                    timeZone: tz,
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(post.scheduled_at))
                : "—:—";
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => onPostClick(post)}
                  className="group relative flex w-[200px] shrink-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tabular-nums">{time}</span>
                    <span
                      className="size-2.5 rounded-full ring-2 ring-card"
                      style={{ backgroundColor: statusDot(post.status) }}
                    />
                  </div>
                  <div
                    className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.bg} ${meta.fg}`}
                  >
                    <span>{meta.emoji}</span>
                    <span>{meta.label}</span>
                  </div>
                  <p className="line-clamp-2 text-xs font-medium">
                    {post.title || post.caption.slice(0, 60) || (
                      <span className="italic text-muted-foreground">sem conteúdo</span>
                    )}
                  </p>
                  <div className="mt-auto flex items-center justify-between text-[10px] text-muted-foreground">
                    <span className="uppercase">{post.post_type}</span>
                    {post.quality_score != null && <span>⭐ {post.quality_score}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
