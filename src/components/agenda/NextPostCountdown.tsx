import { useEffect, useState } from "react";
import type { Post } from "@/lib/agenda-api";
import { formatScheduledLocal } from "@/lib/timezone";

export function NextPostCountdown({ queue, tz }: { queue: Post[]; tz: string }) {
  const next = queue.find((p) => p.scheduled_at);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!next || !next.scheduled_at) {
    return (
      <div className="text-sm text-muted-foreground">Nenhum post agendado.</div>
    );
  }

  const target = new Date(next.scheduled_at).getTime();
  const diff = Math.max(0, target - now);
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const fmt = formatScheduledLocal(next.scheduled_at, tz);

  return (
    <div>
      <div className="font-mono text-3xl font-bold tabular-nums text-primary">
        {String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">até a publicação</p>
      <div className="mt-3 line-clamp-2 text-sm font-medium">
        {next.title || next.caption.slice(0, 80) || "(sem título)"}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {fmt?.full} · {fmt?.tzLabel}
      </p>
    </div>
  );
}
