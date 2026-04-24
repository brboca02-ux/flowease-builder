import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ListOrdered, Sparkles } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useRealtimePosts, useUpdatePost, type Post } from "@/lib/agenda-api";
import { QueueCard } from "@/components/agenda/QueueCard";
import { WebhookHealthBanner } from "@/components/agenda/WebhookHealthBanner";
import { QueueListSkeleton } from "@/components/agenda/skeletons/QueueListSkeleton";
import { QueryErrorState } from "@/components/agenda/QueryErrorState";
import { toast } from "sonner";

export const Route = createFileRoute("/agenda/fila")({
  head: () => ({
    meta: [
      { title: "Fila — Pipeline de Postagem" },
      {
        name: "description",
        content: "Timeline cronológica dos posts agendados, com reordenação rápida e ações de publicação.",
      },
      { property: "og:title", content: "Fila — Pipeline de Postagem" },
      {
        property: "og:description",
        content: "Pipeline de elite: reordene, ajuste horários e publique imediatamente.",
      },
    ],
  }),
  component: AgendaFila,
  errorComponent: ({ error }) => (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-md text-center text-sm text-destructive">
        Erro ao carregar a fila: {error.message}
      </div>
    </div>
  ),
});

/**
 * Posts visíveis na fila: status agendado/em trânsito + sem aprovação pendente
 * + scheduled_at futuro (ou em andamento). Atualiza a cada 15s via realtime
 * + polling backup.
 */
function useQueuePosts() {
  return useQuery({
    queryKey: ["posts", "queue", "pipeline"],
    queryFn: async () => {
      const cutoff = new Date(Date.now() - 5 * 60_000).toISOString(); // mostra os 5min passados também
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .in("status", ["scheduled", "in_transit", "publishing", "sent_to_buffer", "awaiting_confirmation", "error"])
        .eq("pending_approval", false)
        .gte("scheduled_at", cutoff)
        .order("scheduled_at", { ascending: true })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as Post[];
    },
    refetchInterval: 15_000,
  });
}

function AgendaFila() {
  useRealtimePosts();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const tz = profile?.timezone ?? "America/Sao_Paulo";
  const { data: posts = [], isLoading, isError, error, refetch } = useQueuePosts();
  const updatePost = useUpdatePost();
  const [busyId, setBusyId] = useState<string | null>(null);

  // Detecta conflitos: posts no mesmo minuto
  const conflictMinutes = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      if (!p.scheduled_at) return;
      const minute = p.scheduled_at.slice(0, 16); // ISO até "YYYY-MM-DDTHH:MM"
      counts.set(minute, (counts.get(minute) ?? 0) + 1);
    });
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([k]) => k));
  }, [posts]);

  function isConflict(p: Post): boolean {
    if (!p.scheduled_at) return false;
    return conflictMinutes.has(p.scheduled_at.slice(0, 16));
  }

  async function withBusy(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro inesperado";
      toast.error(msg);
    } finally {
      setBusyId(null);
      qc.invalidateQueries({ queryKey: ["posts"] });
      void router.invalidate();
    }
  }

  /** Troca os horários entre dois posts adjacentes (preserva slots Auto-Pilot). */
  async function swap(a: Post, b: Post) {
    if (!a.scheduled_at || !b.scheduled_at) {
      throw new Error("Posts sem horário definido");
    }
    // Update sequencial (RLS exige user_id; já validado pela política)
    await updatePost.mutateAsync({ id: a.id, patch: { scheduled_at: b.scheduled_at } });
    await updatePost.mutateAsync({ id: b.id, patch: { scheduled_at: a.scheduled_at } });
    toast.success(`Trocada ordem: ${a.title ?? "post"} ↔ ${b.title ?? "post"}`);
  }

  /** Desloca scheduled_at em ±N minutos. Bloqueia se gerar conflito. */
  async function shift(p: Post, minutes: number) {
    if (!p.scheduled_at) throw new Error("Post sem horário");
    const next = new Date(new Date(p.scheduled_at).getTime() + minutes * 60_000);
    if (next.getTime() < Date.now() - 60_000) {
      throw new Error("Não é possível reagendar para o passado");
    }
    const nextIso = next.toISOString();
    const nextMinute = nextIso.slice(0, 16);
    const collision = posts.some(
      (other) => other.id !== p.id && other.scheduled_at?.slice(0, 16) === nextMinute,
    );
    if (collision) {
      throw new Error("Conflito: já existe post nesse minuto. Use ↑↓ para trocar.");
    }
    await updatePost.mutateAsync({ id: p.id, patch: { scheduled_at: nextIso } });
    toast.success(`${minutes > 0 ? "Adiado" : "Antecipado"} ${Math.abs(minutes)}min`);
  }

  /** Antecipa para o próximo minuto cheio — o Vigia (cron) pega no próximo tick. */
  async function publishNow(p: Post) {
    const next = new Date(Math.ceil(Date.now() / 60_000) * 60_000); // próximo minuto cheio
    const nextIso = next.toISOString();
    const nextMinute = nextIso.slice(0, 16);
    const collision = posts.some(
      (other) => other.id !== p.id && other.scheduled_at?.slice(0, 16) === nextMinute,
    );
    if (collision) {
      // empurra +1 minuto se houver colisão
      next.setMinutes(next.getMinutes() + 1);
    }
    await updatePost.mutateAsync({
      id: p.id,
      patch: {
        scheduled_at: next.toISOString(),
        status: "scheduled",
        next_retry_at: null,
        error_message: null,
      },
    });
    toast.success("Post movido para o próximo tick do Vigia (até 1 min).");
  }

  /** Pausa: marca como pendente de aprovação — sai da fila até reaprovar. */
  async function pause(p: Post) {
    await updatePost.mutateAsync({
      id: p.id,
      patch: { pending_approval: true, status: "draft" },
    });
    toast.message("Post pausado", {
      description: "Volte para 'Aprovação' para retomar.",
    });
  }

  return (
    <div className="flex h-full flex-col overflow-auto bg-gradient-to-b from-background via-background to-[#0F1B3D]/15">
      <WebhookHealthBanner />
      <div className="flex-1 p-4">
        <header className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold">
              <ListOrdered className="size-5 text-[#C9A84C]" />
              Fila de Postagem
              <span className="ml-2 rounded-full bg-[#1E3A8A]/15 px-2 py-0.5 text-xs font-semibold text-[#1E3A8A]">
                {posts.length}
              </span>
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Timeline cronológica · O Vigia executa a cada 1 minuto
            </p>
          </div>
          {conflictMinutes.size > 0 && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
              <strong className="text-destructive">
                ⚠ {conflictMinutes.size} conflito(s) de horário
              </strong>
              <div className="text-destructive/80">Use ±30min para resolver</div>
            </div>
          )}
        </header>

        {isLoading && <QueueListSkeleton count={5} />}

        {!isLoading && isError && (
          <QueryErrorState
            title="Erro ao carregar a fila"
            message={error instanceof Error ? error.message : undefined}
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && posts.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid place-items-center py-16"
          >
            <div className="max-w-sm rounded-xl border border-[#C9A84C]/20 bg-gradient-to-br from-[#0F1B3D]/40 to-[#1E3A8A]/30 p-8 text-center backdrop-blur-md">
              <Sparkles className="mx-auto mb-3 size-8 text-[#C9A84C]" />
              <h2 className="text-base font-bold text-white">Nada na fila ainda</h2>
              <p className="mt-1 text-xs text-white/70">
                Aprove posts em <strong>Aprovação</strong> para enchê-la.
              </p>
            </div>
          </motion.div>
        )}

        {posts.length > 0 && (
          <div className="relative space-y-2">
            <span
              className="pointer-events-none absolute left-[31px] top-2 bottom-2 w-px"
              style={{
                background:
                  "linear-gradient(to bottom, transparent, #C9A84C40 10%, #C9A84C40 90%, transparent)",
              }}
              aria-hidden
            />
            <AnimatePresence initial={false}>
              {posts.map((p, i) => (
                <QueueCard
                  key={p.id}
                  post={p}
                  tz={tz}
                  isFirst={i === 0}
                  isLast={i === posts.length - 1}
                  conflict={isConflict(p)}
                  busy={busyId === p.id}
                  onMoveUp={() => withBusy(p.id, () => swap(p, posts[i - 1]))}
                  onMoveDown={() => withBusy(p.id, () => swap(p, posts[i + 1]))}
                  onShift={(min) => withBusy(p.id, () => shift(p, min))}
                  onPublishNow={() => withBusy(p.id, () => publishNow(p))}
                  onPause={() => withBusy(p.id, () => pause(p))}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

