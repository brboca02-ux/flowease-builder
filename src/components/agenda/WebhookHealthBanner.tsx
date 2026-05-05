/**
 * Banner global que avisa quando o webhook do Make.com está com erro 410
 * (URL expirada) ou ausente. Aparece no topo da Agenda e da Fila.
 *
 * Detecta 3 cenários:
 *   1. Sem webhook configurado em user_credentials.
 *   2. Heartbeat do webhook reportou "failed".
 *   3. Algum post recente tem error_message contendo "410" / "WEBHOOK_GONE".
 *
 * Quando há falha (heartbeat_failed ou recent_410), abre AUTOMATICAMENTE
 * um modal com WebhookLockField para reconfigurar sem sair da tela.
 */

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { WebhookLockField } from "@/components/agenda/WebhookLockField";

type HealthState =
  | { ok: true }
  | { ok: false; reason: "no_webhook" | "heartbeat_failed" | "recent_410"; detail?: string };

async function checkWebhookHealth(): Promise<HealthState> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: true };

  const { data: creds } = await supabase
    .from("user_credentials")
    .select("label, is_valid, last_heartbeat_status")
    .eq("user_id", user.id)
    .eq("provider", "webhook")
    .in("label", ["make_primary", "make_backup"]);

  const validRows = (creds ?? []).filter((c) => c.is_valid);
  if (validRows.length === 0) {
    return { ok: false, reason: "no_webhook" };
  }
  const allFailed = validRows.every((c) => c.last_heartbeat_status === "failed");
  if (allFailed) {
    return { ok: false, reason: "heartbeat_failed" };
  }

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: errPosts } = await supabase
    .from("instagram_posts")
    .select("id, error_message, updated_at")
    .eq("user_id", user.id)
    .or("error_message.ilike.%410%,error_message.eq.WEBHOOK_GONE,error_message.eq.WEBHOOK_NOT_CONFIGURED")
    .gte("updated_at", since)
    .limit(1);

  if ((errPosts?.length ?? 0) > 0) {
    return { ok: false, reason: "recent_410", detail: errPosts![0].error_message ?? undefined };
  }

  return { ok: true };
}

const REASON_COPY: Record<
  Exclude<HealthState, { ok: true }>["reason"],
  { title: string; body: string }
> = {
  no_webhook: {
    title: "Nenhum webhook do Make.com configurado",
    body: "Sem webhook, os posts agendados não conseguem publicar. Configure agora para liberar a fila.",
  },
  heartbeat_failed: {
    title: "Webhook do Make.com está offline",
    body: "O último heartbeat falhou. Verifique se o cenário no Make ainda está ativo e a URL é válida.",
  },
  recent_410: {
    title: "Webhook respondeu 410 — URL expirou",
    body: "O Make.com invalidou seu webhook (cenário deletado ou recriado). Cole a nova URL para retomar as publicações.",
  },
};

const SESSION_DISMISS_KEY = "webhook-health-modal-dismissed-v1";

export function WebhookHealthBanner() {
  const { data: health } = useQuery({
    queryKey: ["webhook-health"],
    queryFn: checkWebhookHealth,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const [modalOpen, setModalOpen] = useState(false);

  // Auto-abre modal quando detecta falha "ativa" (não para no_webhook,
  // que já leva o usuário à página de setup).
  useEffect(() => {
    if (!health || health.ok) return;
    if (health.reason !== "recent_410" && health.reason !== "heartbeat_failed") return;
    try {
      if (sessionStorage.getItem(SESSION_DISMISS_KEY) === health.reason) return;
    } catch {
      /* ignore */
    }
    setModalOpen(true);
  }, [health]);

  function dismissModal() {
    setModalOpen(false);
    try {
      if (health && !health.ok) sessionStorage.setItem(SESSION_DISMISS_KEY, health.reason);
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <AnimatePresence>
        {health && !health.ok && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="border-b border-[#C9A84C]/40 bg-gradient-to-r from-red-950/95 via-[#1a0d18] to-[#0F1B3D]/95 px-4 py-3 text-white shadow-[0_4px_20px_-6px_rgba(220,38,38,0.5)]"
          >
            <div className="mx-auto flex max-w-6xl items-center gap-3">
              <motion.div
                animate={{
                  boxShadow: [
                    "0 0 0 0 rgba(220,38,38,0.7)",
                    "0 0 0 8px rgba(220,38,38,0)",
                  ],
                }}
                transition={{ duration: 1.6, repeat: Infinity }}
                className="grid size-9 shrink-0 place-items-center rounded-full bg-red-500/20 text-red-300 ring-1 ring-red-400/40"
              >
                <AlertTriangle className="size-4" />
              </motion.div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-tight">
                  <span className="text-red-300">⚠</span>{" "}
                  {REASON_COPY[health.reason].title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-white/70">
                  {REASON_COPY[health.reason].body}
                  {health.reason === "recent_410" && health.detail ? (
                    <span className="ml-1 italic text-red-300/80">({health.detail})</span>
                  ) : null}
                </p>
              </div>

              {health.reason === "no_webhook" ? (
                <Link
                  to="/agenda/ops"
                  search={{ tab: "make" }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#C9A84C] bg-[#C9A84C] px-3 py-1.5 text-xs font-bold text-[#0F1B3D] shadow-[0_2px_12px_rgba(201,168,76,0.45)] transition-transform hover:scale-[1.03] hover:bg-[#d4b658]"
                >
                  Reconfigurar agora
                  <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#C9A84C] bg-[#C9A84C] px-3 py-1.5 text-xs font-bold text-[#0F1B3D] shadow-[0_2px_12px_rgba(201,168,76,0.45)] transition-transform hover:scale-[1.03] hover:bg-[#d4b658]"
                >
                  Reconfigurar agora
                  <ArrowRight className="size-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de auto-correção */}
      <Dialog open={modalOpen} onOpenChange={(o) => (o ? setModalOpen(true) : dismissModal())}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-red-500" />
              Reconectar Webhook Make.com
            </DialogTitle>
            <DialogDescription>
              {health && !health.ok ? REASON_COPY[health.reason].body : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <WebhookLockField
              slot="make_primary"
              title="Webhook PRIMARY"
              subtitle="Cole aqui a nova URL gerada no cenário do Make.com."
            />
            <div className="flex justify-between gap-2 pt-2">
              <Link
                to="/agenda/acelera-ia"
                className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                onClick={dismissModal}
              >
                Voltar ao Motor de Conteúdo →
              </Link>
              <Button variant="ghost" size="sm" onClick={dismissModal}>
                <X className="mr-1 size-3.5" /> Fechar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
