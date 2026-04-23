import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  CheckCircle2,
  Trash2,
  RefreshCw,
  Inbox,
  Loader2,
  FileEdit,
  Flame,
  Zap,
  Drama,
  Target,
  Scissors,
  Lightbulb,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import {
  usePendingApproval,
  useApprovePost,
  useBulkApprove,
  useBulkReject,
  useUpdatePost,
  useRegeneratePost,
  useApplyRegenerate,
  useGenerateHeadlines,
  CATEGORY_META,
  type ContentCategory,
  type Post,
  type PostType,
  type RegenerateHint,
  type RegenerateResult,
} from "@/lib/agenda-api";
import { enrichHashtags } from "@/lib/dsv-prompts";
import { InstagramMockup } from "@/components/agenda/InstagramMockup";
import { CompareDialog, type CompareDialogData } from "@/components/agenda/CompareDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { diffWords } from "diff";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/agenda/aprovacao")({
  head: () => ({ meta: [{ title: "Aprovação — Agenda Instagram" }] }),
  component: ApprovalPage,
});

const FORMAT_META: Record<PostType, { label: string; emoji: string }> = {
  feed: { label: "Feed", emoji: "🖼️" },
  reels: { label: "Reels", emoji: "🎬" },
  carousel: { label: "Carrossel", emoji: "🗂️" },
  story: { label: "Story", emoji: "📱" },
};

const PAIN_HINTS: { hint: RegenerateHint; label: string; Icon: typeof Flame; tone: string }[] = [
  { hint: "fear_curve", label: "Curva do Medo", Icon: Drama, tone: "from-red-600 to-orange-500" },
  { hint: "aggressive", label: "Mais agressivo", Icon: Zap, tone: "from-orange-500 to-amber-500" },
  { hint: "pain", label: "Aumentar a dor", Icon: Flame, tone: "from-rose-600 to-red-500" },
  { hint: "direct", label: "Direto e vendedor", Icon: Target, tone: "from-amber-600 to-yellow-500" },
  { hint: "seller", label: "Menos bonito, mais vendedor", Icon: Scissors, tone: "from-yellow-600 to-amber-500" },
];

/**
 * Enriquece hashtags do post no banco antes de aprovar.
 * Retorna a lista de tags adicionadas para exibir no toast.
 */
async function enrichPostHashtags(post: Post): Promise<string[]> {
  const { final, added } = enrichHashtags(post.hashtags ?? [], post.caption, post.title);
  if (added.length === 0) return [];
  const { error } = await supabase
    .from("instagram_posts")
    .update({ hashtags: final })
    .eq("id", post.id);
  if (error) throw error;
  return added;
}

function ApprovalPage() {
  const { data: posts = [], isLoading } = usePendingApproval();
  const approve = useApprovePost();
  const bulkApprove = useBulkApprove();
  const bulkReject = useBulkReject();
  const updatePost = useUpdatePost();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<ContentCategory | "all">("all");
  const [formatFilter, setFormatFilter] = useState<PostType | "all">("all");
  const [compareData, setCompareData] = useState<{
    id: string;
    result: RegenerateResult;
    source: Post;
  } | null>(null);

  const filtered = posts.filter(
    (p) =>
      (filter === "all" || p.content_category === filter) &&
      (formatFilter === "all" || (p.post_type ?? "feed") === formatFilter),
  );
  const counts = posts.reduce(
    (acc, p) => {
      const c = (p.content_category ?? "educational") as ContentCategory;
      acc[c] = (acc[c] ?? 0) + 1;
      return acc;
    },
    {} as Record<ContentCategory, number>,
  );
  const formatCounts = posts.reduce(
    (acc, p) => {
      const f = (p.post_type ?? "feed") as PostType;
      acc[f] = (acc[f] ?? 0) + 1;
      return acc;
    },
    {} as Record<PostType, number>,
  );

  function toggleSel(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelected(new Set(filtered.map((p) => p.id)));
  }

  async function approveOne(p: Post) {
    try {
      const added = await enrichPostHashtags(p);
      await approve.mutateAsync(p.id);
      toast.success(
        added.length > 0
          ? `Aprovado · ${added.length} hashtag${added.length > 1 ? "s" : ""} DSV adicionada${added.length > 1 ? "s" : ""}`
          : "Aprovado",
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function moveToDraft(p: Post) {
    try {
      // CRÍTICO: limpa scheduled_at para evitar disparo acidental do Vigia.
      await updatePost.mutateAsync({
        id: p.id,
        patch: { status: "draft", pending_approval: false, scheduled_at: null },
      });
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["pending-approval-count"] });
      qc.invalidateQueries({ queryKey: ["posts", "drafts"] });
      toast.success("Movido para Rascunhos", {
        description: "Sem agendamento — vai esperar você ajustar.",
        action: {
          label: "Ver rascunhos",
          onClick: () => {
            window.location.href = "/agenda/rascunhos";
          },
        },
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function changeFormat(p: Post, newFormat: PostType) {
    try {
      await updatePost.mutateAsync({ id: p.id, patch: { post_type: newFormat } });
      toast.success(`Formato → ${FORMAT_META[newFormat].emoji} ${FORMAT_META[newFormat].label}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function doBulkApprove() {
    if (selected.size === 0) return;
    if (!confirm(`Aprovar ${selected.size} posts?`)) return;
    try {
      const ids = [...selected];
      const targets = posts.filter((p) => ids.includes(p.id));
      let totalAdded = 0;
      for (const p of targets) {
        const added = await enrichPostHashtags(p);
        totalAdded += added.length;
      }
      await bulkApprove.mutateAsync(ids);
      toast.success(
        totalAdded > 0
          ? `${ids.length} aprovados · ${totalAdded} hashtag${totalAdded > 1 ? "s" : ""} DSV injetada${totalAdded > 1 ? "s" : ""}`
          : `${ids.length} posts aprovados`,
      );
      setSelected(new Set());
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function doBulkReject() {
    if (selected.size === 0) return;
    if (!confirm(`Rejeitar (excluir) ${selected.size} posts?`)) return;
    try {
      await bulkReject.mutateAsync([...selected]);
      toast.success(`${selected.size} rejeitados`);
      setSelected(new Set());
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (isLoading) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        Carregando fila...
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="grid h-full place-items-center px-4">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-muted">
            <Inbox className="size-7 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold">Nenhum post aguardando aprovação</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Quando o Piloto Automático rodar, os posts aparecerão aqui.
          </p>
          <Link
            to="/agenda/settings"
            className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Configurar piloto
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4">
      {/* Format Tabs (acima das categorias) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Formato:
        </span>
        <FilterChip
          active={formatFilter === "all"}
          onClick={() => setFormatFilter("all")}
          label={`Todos (${posts.length})`}
        />
        {(Object.keys(FORMAT_META) as PostType[]).map((f) => (
          <FilterChip
            key={f}
            active={formatFilter === f}
            onClick={() => setFormatFilter(f)}
            label={`${FORMAT_META[f].emoji} ${FORMAT_META[f].label} (${formatCounts[f] ?? 0})`}
          />
        ))}
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Categoria:
        </span>
        <FilterChip
          active={filter === "all"}
          onClick={() => setFilter("all")}
          label={`Todas (${posts.length})`}
        />
        {(Object.keys(CATEGORY_META) as ContentCategory[]).map((c) => (
          <FilterChip
            key={c}
            active={filter === c}
            onClick={() => setFilter(c)}
            label={`${CATEGORY_META[c].emoji} ${CATEGORY_META[c].label} (${counts[c] ?? 0})`}
            color={CATEGORY_META[c].color}
          />
        ))}
      </div>

      {/* Bulk actions */}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2 text-sm">
        <Button size="sm" variant="ghost" onClick={selectAllVisible}>
          Selecionar todos visíveis
        </Button>
        <span className="text-xs text-muted-foreground">{selected.size} selecionados</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={doBulkApprove} disabled={selected.size === 0}>
            <CheckCircle2 className="mr-1 size-4" /> Aprovar
          </Button>
          <Button size="sm" variant="destructive" onClick={doBulkReject} disabled={selected.size === 0}>
            <Trash2 className="mr-1 size-4" /> Rejeitar
          </Button>
        </div>
      </div>

      {/* Cards */}
      <div className="space-y-3">
        {filtered.map((p) => (
          <ApprovalCard
            key={p.id}
            post={p}
            selected={selected.has(p.id)}
            onToggle={() => toggleSel(p.id)}
            onApprove={() => approveOne(p)}
            onMoveToDraft={() => moveToDraft(p)}
            onChangeFormat={(f) => changeFormat(p, f)}
            onRegenerated={(result) => setCompareData({ id: p.id, result, source: p })}
          />
        ))}
      </div>

      {compareData && (
        <CompareDialog
          data={compareData}
          onClose={() => setCompareData(null)}
        />
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  color,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  color?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-muted-foreground hover:border-foreground/50",
      )}
      style={active && color ? { background: color, borderColor: color } : undefined}
    >
      {label}
    </button>
  );
}

function ApprovalCard({
  post,
  selected,
  onToggle,
  onApprove,
  onMoveToDraft,
  onChangeFormat,
  onRegenerated,
}: {
  post: Post;
  selected: boolean;
  onToggle: () => void;
  onApprove: () => Promise<void> | void;
  onMoveToDraft: () => Promise<void> | void;
  onChangeFormat: (f: PostType) => Promise<void> | void;
  onRegenerated: (r: RegenerateResult) => void;
}) {
  const cat = (post.content_category ?? "educational") as ContentCategory;
  const meta = CATEGORY_META[cat];
  const regen = useRegeneratePost();
  const headlines = useGenerateHeadlines();
  const updatePost = useUpdatePost();
  const [activeHint, setActiveHint] = useState<RegenerateHint | null>(null);
  const [headlineList, setHeadlineList] = useState<string[]>([]);
  const [headlinesOpen, setHeadlinesOpen] = useState(false);

  const formatType = (post.post_type ?? "feed") as PostType;

  async function doRegen(hint: RegenerateHint, new_category?: ContentCategory) {
    setActiveHint(hint);
    try {
      const r = await regen.mutateAsync({ post_id: post.id, hint, new_category });
      onRegenerated(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setActiveHint(null);
    }
  }

  async function loadHeadlines() {
    setHeadlinesOpen(true);
    if (headlineList.length > 0) return;
    try {
      const list = await headlines.mutateAsync(post.id);
      setHeadlineList(list);
    } catch (e) {
      toast.error((e as Error).message);
      setHeadlinesOpen(false);
    }
  }

  async function applyHeadline(h: string) {
    try {
      await updatePost.mutateAsync({ id: post.id, patch: { title: h } });
      toast.success("Título atualizado");
      setHeadlinesOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const scheduledLabel = post.scheduled_at
    ? new Date(post.scheduled_at).toLocaleString("pt-BR", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  return (
    <Card className="p-3">
      <div className="grid gap-4 md:grid-cols-[1fr_240px]">
        {/* === Coluna texto + ações === */}
        <div className="flex items-start gap-3">
          <Checkbox checked={selected} onCheckedChange={onToggle} className="mt-1" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge style={{ background: meta.color, color: "white" }}>
                {meta.emoji} {meta.label}
              </Badge>
              <Badge variant="outline" className="border-[#C9A227]/40 text-[#0A1F44] dark:text-[#C9A227]">
                {FORMAT_META[formatType].emoji} {FORMAT_META[formatType].label}
              </Badge>
              <span className="text-xs text-muted-foreground">📅 {scheduledLabel}</span>
            </div>
            {post.title && <p className="font-semibold">{post.title}</p>}
            <p className="whitespace-pre-line text-sm text-muted-foreground">{post.caption}</p>
            {post.hashtags.length > 0 && (
              <p className="text-xs text-blue-600 dark:text-blue-400">{post.hashtags.join(" ")}</p>
            )}

            {/* Linha de ações principais */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Button size="sm" onClick={onApprove}>
                <CheckCircle2 className="mr-1 size-3.5" /> Aprovar
              </Button>
              <Button size="sm" variant="outline" onClick={onMoveToDraft}>
                <FileEdit className="mr-1 size-3.5" /> Rascunho
              </Button>

              {/* Select de formato — persiste em post_type */}
              <Select value={formatType} onValueChange={(v) => onChangeFormat(v as PostType)}>
                <SelectTrigger className="h-8 w-[140px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(FORMAT_META) as PostType[]).map((f) => (
                    <SelectItem key={f} value={f} className="text-xs">
                      {FORMAT_META[f].emoji} {FORMAT_META[f].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" disabled={regen.isPending}>
                    {regen.isPending ? (
                      <Loader2 className="mr-1 size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1 size-3.5" />
                    )}
                    Regenerar
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => doRegen("tone_shift")}>Mudar tom</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => doRegen("compress")}>Mais curto</DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Trocar categoria</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      {(Object.keys(CATEGORY_META) as ContentCategory[]).map((c) => (
                        <DropdownMenuItem key={c} onClick={() => doRegen("category_change", c)}>
                          {CATEGORY_META[c].emoji} {CATEGORY_META[c].label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => doRegen("full")}>Refazer do zero</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Popover open={headlinesOpen} onOpenChange={setHeadlinesOpen}>
                <PopoverTrigger asChild>
                  <Button size="sm" variant="outline" onClick={loadHeadlines} disabled={headlines.isPending}>
                    {headlines.isPending ? (
                      <Loader2 className="mr-1 size-3.5 animate-spin" />
                    ) : (
                      <Lightbulb className="mr-1 size-3.5" />
                    )}
                    3 hooks
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80 space-y-2" align="start">
                  <p className="text-xs font-bold uppercase text-muted-foreground">
                    Hooks alternativos (clique para aplicar)
                  </p>
                  {headlines.isPending && (
                    <p className="text-xs text-muted-foreground">Gerando 3 títulos…</p>
                  )}
                  {headlineList.map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => applyHeadline(h)}
                      className="w-full rounded-md border border-border bg-muted/30 p-2 text-left text-xs hover:border-[#C9A227] hover:bg-[#C9A227]/10"
                    >
                      <span className="mr-1.5 inline-flex size-4 items-center justify-center rounded-full bg-[#C9A227] text-[10px] font-bold text-[#0A1F44]">
                        {i + 1}
                      </span>
                      {h}
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            </div>

            {/* === Linha DSV Pain Injection === */}
            <div className="rounded-lg border border-[#C9A227]/30 bg-gradient-to-r from-[#0A1F44]/5 via-[#C9A227]/5 to-[#0A1F44]/5 p-2">
              <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#0A1F44] dark:text-[#C9A227]">
                <Flame className="size-3 text-rose-600" />
                Refinar para conversão (DSV Pain Injection)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PAIN_HINTS.map(({ hint, label, Icon, tone }) => {
                  const loading = activeHint === hint;
                  return (
                    <Button
                      key={hint}
                      size="sm"
                      variant="outline"
                      disabled={regen.isPending}
                      onClick={() => doRegen(hint)}
                      className={cn(
                        "h-7 border-transparent bg-gradient-to-r text-[11px] font-semibold text-white shadow-sm hover:opacity-90",
                        tone,
                      )}
                    >
                      {loading ? (
                        <Loader2 className="mr-1 size-3 animate-spin" />
                      ) : (
                        <Icon className="mr-1 size-3" />
                      )}
                      {label}
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* === Coluna preview do feed === */}
        <div className="hidden md:block">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Preview no feed
          </p>
          <InstagramMockup
            imageUrl={post.media_url}
            caption={post.caption}
            hashtags={post.hashtags}
            postType={formatType}
          />
        </div>
      </div>
    </Card>
  );
}

function CompareDialog({
  data,
  onClose,
}: {
  data: { id: string; result: RegenerateResult; source: Post };
  onClose: () => void;
}) {
  const apply = useApplyRegenerate();
  const duplicate = useDuplicateAsDraft();
  const { previous, next } = data.result;
  const diff = diffWords(previous.caption, next.caption);

  async function accept() {
    try {
      await apply.mutateAsync({ id: data.id, previous, next });
      toast.success("Versão nova aplicada");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveAsDraft() {
    try {
      await duplicate.mutateAsync({
        source: data.source,
        overrides: { title: next.title, caption: next.caption, hashtags: next.hashtags },
      });
      toast.success("Rascunho salvo · munição acumulada", {
        description: "Veja em Rascunhos a qualquer momento.",
        action: {
          label: "Ver rascunhos",
          onClick: () => {
            window.location.href = "/agenda/rascunhos";
          },
        },
      });
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Comparar versões</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Antes</p>
            <p className="whitespace-pre-line text-sm">{previous.caption}</p>
          </div>
          <div className="rounded-md border-2 border-primary p-3">
            <p className="mb-2 text-xs font-bold uppercase text-primary">Depois</p>
            <p className="whitespace-pre-line text-sm">{next.caption}</p>
          </div>
        </div>
        <div className="rounded-md border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Diff</p>
          <p className="whitespace-pre-wrap text-xs">
            {diff.map((part, i) => (
              <span
                key={i}
                className={cn(
                  part.added && "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400",
                  part.removed && "bg-destructive/20 text-destructive line-through",
                )}
              >
                {part.value}
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Manter original
          </Button>
          <Button variant="outline" onClick={saveAsDraft} disabled={duplicate.isPending}>
            {duplicate.isPending ? (
              <Loader2 className="mr-1 size-4 animate-spin" />
            ) : (
              <Save className="mr-1 size-4" />
            )}
            Salvar como rascunho
          </Button>
          <Button onClick={accept} disabled={apply.isPending}>
            {apply.isPending ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Zap className="mr-1 size-4" />}
            Aceitar nova
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
