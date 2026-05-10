/**
 * SystemHealthBanner — banner global (topo do layout /agenda) que sinaliza
 * problemas operacionais que NÃO são cobertos pelo WebhookHealthBanner.
 *
 * Detecta:
 *  - Jobs do Acelera IA travados em "processing" sem heartbeat há >5min.
 *  - Autopilot run com status "error" nas últimas 24h.
 *
 * Cada alerta tem CTA para a tela onde o usuário pode investigar/agir.
 * Banner é dismissível por sessão (sessionStorage) para não atrapalhar o fluxo
 * de quem já viu o aviso, mas reaparece no próximo refresh se o problema
 * persistir.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, X, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import {
  AUTOPILOT_RUN_ERROR_STATUSES,
  normalizeRunStatus,
} from "@/lib/autopilot-status";

interface HealthAlert {
  key: string;
  severity: "warn" | "error";
  message: string;
  to: string;
  search?: Record<string, any>;
  cta: string;
  icon: React.ReactNode;
}

const STUCK_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutos
const DISMISS_KEY_PREFIX = "system-health-dismissed:";

function isDismissed(key: string): boolean {
  if (typeof window === "undefined") return false;
  return sessionStorage.getItem(DISMISS_KEY_PREFIX + key) === "1";
}

function dismiss(key: string) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(DISMISS_KEY_PREFIX + key, "1");
}

async function fetchSystemHealth(): Promise<HealthAlert[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const alerts: HealthAlert[] = [];

  // 1) Jobs do Acelera IA travados
  const cutoff = new Date(Date.now() - STUCK_THRESHOLD_MS).toISOString();
  const { data: stuck } = await supabase
    .from("creative_jobs")
    .select("id, last_heartbeat_at, started_at")
    .eq("user_id", user.id)
    .eq("status", "processing")
    .or(`last_heartbeat_at.is.null,last_heartbeat_at.lt.${cutoff}`)
    .limit(5);

  if ((stuck?.length ?? 0) > 0) {
    const n = stuck!.length;
    alerts.push({
      key: "stuck-jobs",
      severity: "warn",
      message:
        n === 1
          ? "1 lote do Acelera IA está travado há mais de 5 min"
          : `${n} lotes do Acelera IA estão travados há mais de 5 min`,
      to: "/agenda/ops",
      search: { tab: "health" },
      cta: "Diagnóstico",
      icon: <Sparkles className="size-4" />,
    });
  }

  // 2) Autopilot com erro recente (failed OU partial)
  const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: failedRuns } = await supabase
    .from("autopilot_runs")
    .select("id, error_message, status, created_at")
    .eq("user_id", user.id)
    .in("status", AUTOPILOT_RUN_ERROR_STATUSES as unknown as string[])
    .gte("created_at", since24h)
    .order("created_at", { ascending: false })
    .limit(1);

  if ((failedRuns?.length ?? 0) > 0) {
    const last = failedRuns![0];
    const normalized = normalizeRunStatus(last.status);
    const prefix =
      normalized === "partial"
        ? "Piloto automático com problemas"
        : "Piloto automático falhou";
    alerts.push({
      key: `autopilot-error:${last.id}`,
      severity: "error",
      message: `${prefix}: ${
        (last.error_message ?? "erro desconhecido").slice(0, 80)
      }`,
      to: "/agenda/ops",
      search: { tab: "health" },
      cta: "Diagnóstico",
      icon: <AlertTriangle className="size-4" />,
    });
  }

  return alerts;
}

export function SystemHealthBanner() {
  const { data: alerts = [] } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  // Re-render trigger after dismiss
  const [, setTick] = useState(0);
  useEffect(() => {
    // no-op: forces rerender path when dismiss() is called
  }, []);

  const visible = useMemo(
    () => alerts.filter((a) => !isDismissed(a.key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alerts, setTick],
  );

  if (visible.length === 0) return null;

  return (
    <div className="border-b border-border bg-background">
      <AnimatePresence initial={false}>
        {visible.map((a) => (
          <motion.div
            key={a.key}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className={`flex items-center gap-3 px-4 py-2 text-xs ${
              a.severity === "error"
                ? "bg-destructive/10 text-destructive"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
            }`}
            role="status"
          >
            <span className="shrink-0">{a.icon}</span>
            <span className="flex-1 truncate font-medium">{a.message}</span>
            <Link
              to={a.to as any}
              search={a.search as any}
              className="flex items-center gap-1 rounded-md border border-current/30 px-2 py-1 text-[11px] font-bold uppercase tracking-wider transition hover:bg-current/10"
            >
              {a.cta} <ArrowRight className="size-3" />
            </Link>
            <button
              onClick={() => {
                dismiss(a.key);
                setTick((n) => n + 1);
              }}
              aria-label="Dispensar"
              className="rounded p-1 transition hover:bg-current/10"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
