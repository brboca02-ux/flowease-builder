import { useState } from "react";
import { useProfile, useUpcomingQueue } from "@/lib/agenda-api";
import { AlertCircle, X } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function ProactiveAlerts() {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const { data: profile } = useProfile();
  const { data: queue = [] } = useUpcomingQueue(50);

  const alerts: { id: string; msg: string; cta?: { label: string; to: string } }[] = [];

  if (profile && !profile.buffer_connected) {
    alerts.push({
      id: "buffer",
      msg: "Integração Make.com não conectada — posts não serão publicados de verdade.",
      cta: { label: "Configurar", to: "/agenda/setup-make" },
    });
  }

  const noMedia = queue.filter((p) => !p.media_url).length;
  if (noMedia > 0) {
    alerts.push({
      id: "media",
      msg: `${noMedia} posts agendados sem mídia.`,
      cta: { label: "Ver agenda", to: "/agenda" },
    });
  }

  const visible = alerts.filter((a) => !dismissed.has(a.id));
  if (visible.length === 0) return null;

  return (
    <div className="mb-4 space-y-2">
      {visible.map((a) => (
        <div
          key={a.id}
          className="flex items-center gap-2 rounded-md border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-sm"
        >
          <AlertCircle className="size-4 shrink-0 text-yellow-700" />
          <span className="flex-1 text-yellow-900">{a.msg}</span>
          {a.cta && (
            <Link
              to={a.cta.to}
              className="rounded bg-yellow-600 px-2 py-0.5 text-xs font-medium text-white"
            >
              {a.cta.label}
            </Link>
          )}
          <button
            type="button"
            onClick={() => setDismissed((s) => new Set(s).add(a.id))}
            className="rounded p-1 hover:bg-yellow-500/20"
            aria-label="Dispensar"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
