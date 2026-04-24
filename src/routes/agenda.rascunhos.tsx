import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  useDrafts,
  useDeletePost,
  useDuplicatePost,
  useUpdatePost,
  useProfile,
  useRealtimePosts,
  type Post,
  type RegenerateResult,
} from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PostDetailPanel } from "@/components/agenda/PostDetailPanel";
import { PainInjectionBar } from "@/components/agenda/PainInjectionBar";
import { CompareDialog, type CompareDialogData } from "@/components/agenda/CompareDialog";
import { ModelosNavigation, type ModelosFilters } from "@/components/agenda/ModelosNavigation";
import { PostListSkeleton } from "@/components/agenda/skeletons/PostListSkeleton";
import { QueryErrorState } from "@/components/agenda/QueryErrorState";
import { formatScheduledLocal } from "@/lib/timezone";
import { FileEdit, CalendarClock, Copy, Trash2, Pencil, Plus, Sparkles, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useRevisaoHumanaStore,
  isAlreadySent as isAlreadySentInItems,
} from "@/stores/revisaoHumanaStore";

export const Route = createFileRoute("/agenda/rascunhos")({
  head: () => ({
    meta: [
      { title: "Rascunhos — Agenda Instagram" },
      {
        name: "description",
        content: "Todos os posts em rascunho. Edite, agende ou exclua antes de publicar.",
      },
    ],
  }),
  component: RascunhosPage,
  errorComponent: ({ error }) => (
    <QueryErrorState
      title="Erro ao carregar rascunhos"
      message={error.message}
      onRetry={() => window.location.reload()}
    />
  ),
});

function RascunhosPage() {
  useRealtimePosts();
  const { data: profile } = useProfile();
  const tz = profile?.timezone ?? "America/Sao_Paulo";
  const { data: drafts = [], isLoading, isError, error, refetch } = useDrafts();
  const update = useUpdatePost();
  const del = useDeletePost();
  const dup = useDuplicatePost();

  const [editing, setEditing] = useState<Post | null>(null);
  const [creating, setCreating] = useState(false);
  const [compareData, setCompareData] = useState<CompareDialogData | null>(null);
  const [filters, setFilters] = useState<ModelosFilters>({ format: "all", category: "all" });
  /** id do rascunho atualmente sendo enviado para o Acelera IA. */
  const [sendingId, setSendingId] = useState<string | null>(null);

  const navigate = useNavigate();

  // Bloco 5 — store global (Zustand). Lê o set inteiro para que mudanças
  // em qualquer card revalidem o estado "já enviado" sem trabalho extra.
  const sendToReview = useRevisaoHumanaStore((s) => s.sendToReview);
  const reviewItems = useRevisaoHumanaStore((s) => s.items);
  const isAlreadySent = (postId: string) =>
    isAlreadySentInItems(reviewItems, postId);

  const filteredDrafts = useMemo(() => {
    return drafts.filter((p) => {
      const fMatch = filters.format === "all" || (p.post_type ?? "feed") === filters.format;
      const cMatch =
        filters.category === "all" || (p.content_category ?? "educational") === filters.category;
      return fMatch && cMatch;
    });
  }, [drafts, filters]);

  async function scheduleNow(p: Post) {
    if (!p.scheduled_at) {
      // open editor so user picks a date/time
      setEditing(p);
      toast.info("Escolha data e hora para agendar.");
      return;
    }
    try {
      await update.mutateAsync({ id: p.id, patch: { status: "scheduled" } });
      toast.success("Post agendado");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleDuplicate(p: Post) {
    try {
      await dup.mutateAsync({ source: p });
      toast.success("Duplicado como rascunho");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleDelete(p: Post) {
    if (!confirm(`Excluir o rascunho "${p.title ?? "sem título"}"?`)) return;
    try {
      await del.mutateAsync(p.id);
      toast.success("Rascunho excluído");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleSendToAceleraIA(p: Post) {
    if (sendingId) return; // anti clique-duplo global

    const title = p.title?.trim() || "Sem título";
    setSendingId(p.id);

    try {
      // Pequeno delay para o usuário ver o spinner — UX, não tecnicamente
      // necessário. Quando houver backend, vira a chamada real.
      await new Promise((r) => setTimeout(r, 350));

      const result = sendToReview({
        sourceId: p.id,
        title,
        copy: p.caption ?? "",
        thumbnail: p.media_url ?? undefined,
        category: p.content_category ?? "Geral",
      });

      if (!result.ok) {
        toast.error("Não foi possível enviar para o Acelera IA", {
          description: result.message,
        });
        return;
      }

      if (!result.created) {
        toast.info(`"${title}" já está no Acelera IA`, {
          description: "Este rascunho já foi enviado — abra o Acelera IA para revisar.",
          action: {
            label: "Ver no Acelera IA",
            onClick: () => goToAceleraBlock5(),
          },
        });
        return;
      }

      toast.success(`"${title}" enviado para o Acelera IA`, {
        description: "Já aparece no Bloco 5 — Revisão Humana, pronto para curadoria.",
        action: {
          label: "Ver no Bloco 5",
          onClick: () => goToAceleraBlock5(),
        },
      });
    } finally {
      setSendingId(null);
    }
  }

  /** Navega para a Acelera IA e tenta scroll até o Bloco 5. */
  function goToAceleraBlock5() {
    void navigate({ to: "/agenda/acelera-ia" }).then(() => {
      // Aguarda render para encontrar a âncora.
      const tryScroll = (attempts = 0) => {
        const el = document.getElementById("acelera-bloco5");
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if (attempts < 10) {
          window.setTimeout(() => tryScroll(attempts + 1), 100);
        }
      };
      window.setTimeout(() => tryScroll(), 50);
    });
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <FileEdit className="size-5 text-primary" />
            Rascunhos
          </h1>
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? "Carregando..."
              : `${drafts.length} ${drafts.length === 1 ? "rascunho" : "rascunhos"} aguardando finalização.`}
          </p>
        </div>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> Novo rascunho
        </Button>
      </div>

      {isLoading && <PostListSkeleton count={3} />}

      {!isLoading && isError && (
        <QueryErrorState
          title="Erro ao carregar rascunhos"
          message={error instanceof Error ? error.message : undefined}
          onRetry={() => void refetch()}
        />
      )}

      {!isLoading && !isError && drafts.length > 0 && (
        <ModelosNavigation
          posts={drafts}
          filters={filters}
          onFiltersChange={setFilters}
        />
      )}

      {!isLoading && !isError && drafts.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-10 text-center">
          <FileEdit className="size-10 text-muted-foreground" />
          <h2 className="text-lg font-semibold">Nenhum rascunho por aqui</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Quando você criar um post sem agendar, ele aparece aqui para finalizar depois.
          </p>
          <Link to="/">
            <Button variant="outline" size="sm">
              Ir para o calendário
            </Button>
          </Link>
        </Card>
      ) : !isLoading && !isError && filteredDrafts.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 p-8 text-center">
          <p className="text-sm font-medium">Nenhum rascunho com esses filtros</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilters({ format: "all", category: "all" })}
          >
            Limpar filtros
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredDrafts.map((p) => (
            <Card
              key={p.id}
              className="flex flex-col gap-3 p-4 transition hover:border-primary/40"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-muted text-muted-foreground">
                      📝 Rascunho
                    </Badge>
                    {p.scheduled_at &&
                      (() => {
                        const f = formatScheduledLocal(p.scheduled_at, tz);
                        return f ? (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <CalendarClock className="size-3" />
                            {f.date} · {f.time}
                          </span>
                        ) : null;
                      })()}
                  </div>
                  <h3 className="mt-1.5 truncate text-sm font-semibold">
                    {p.title?.trim() || <span className="text-muted-foreground">Sem título</span>}
                  </h3>
                  {p.caption && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{p.caption}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing(p)}
                    title="Editar"
                  >
                    <Pencil className="size-3.5" /> Editar
                  </Button>
                  {(() => {
                    const sent = isAlreadySent(p.id);
                    const sending = sendingId === p.id;
                    const disabled = sent || sending || sendingId !== null;
                    return (
                      <Button
                        size="sm"
                        onClick={() => handleSendToAceleraIA(p)}
                        disabled={disabled}
                        title={
                          sent
                            ? "Este rascunho já está no Acelera IA — Bloco 5"
                            : sending
                              ? "Enviando…"
                              : "Enviar para o Acelera IA (Bloco 5 — Revisão Humana)"
                        }
                        className={
                          sent
                            ? "gap-1.5 bg-emerald-600/90 text-white hover:bg-emerald-600 disabled:opacity-100"
                            : "gap-1.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:from-violet-500 hover:to-fuchsia-500"
                        }
                      >
                        {sent ? (
                          <>
                            <Check className="size-3.5" /> No Acelera IA
                          </>
                        ) : sending ? (
                          <>
                            <Loader2 className="size-3.5 animate-spin" /> Enviando…
                          </>
                        ) : (
                          <>
                            <Sparkles className="size-3.5" /> Enviar para Acelera IA
                          </>
                        )}
                      </Button>
                    );
                  })()}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => scheduleNow(p)}
                    title="Mover para agendado"
                    disabled={update.isPending}
                  >
                    <CalendarClock className="size-3.5" /> Agendar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDuplicate(p)}
                    title="Duplicar"
                    disabled={dup.isPending}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(p)}
                    title="Excluir"
                    className="text-destructive hover:text-destructive"
                    disabled={del.isPending}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>

              {/* === DSV Pain Injection — refinar tom antes de agendar === */}
              <PainInjectionBar
                post={p}
                compact
                onRegenerated={(result) =>
                  setCompareData({ id: p.id, result, source: p })
                }
              />
            </Card>
          ))}
        </div>
      )}

      {compareData && (
        <CompareDialog
          data={compareData}
          onClose={() => setCompareData(null)}
          replaceLabel="Substituir rascunho"
          draftLabel="Salvar como variação"
        />
      )}

      <PostDetailPanel
        open={!!editing || creating}
        post={editing}
        defaultTimezone={tz}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
      />
    </div>
  );
}
