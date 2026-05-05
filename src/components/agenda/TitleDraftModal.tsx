import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
 import { Skeleton } from "@/components/ui/skeleton";
 import { Textarea } from "@/components/ui/textarea";
  import { Copy, RefreshCw, Save, Sparkles, Pencil, Lock, Zap } from "lucide-react";
  import { useNavigate } from "@tanstack/react-router";
 import { AccessControl } from "../auth/AccessControl";
import { toast } from "sonner";
import {
  useGenerateTitleDraft,
  type GenerationInfo,
  type TitleDraft,
  type TitleStyle,
} from "@/lib/agenda-api";
import { cn } from "@/lib/utils";

const STYLE_META: Record<TitleStyle, { label: string; emoji: string; cls: string }> = {
  viral: {
    label: "Viral",
    emoji: "🔥",
    cls: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-300/40",
  },
  autoridade: {
    label: "Autoridade",
    emoji: "🎓",
    cls: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-300/40",
  },
  alerta: {
    label: "Alerta",
    emoji: "⚠️",
    cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300/40",
  },
  oportunidade: {
    label: "Oportunidade",
    emoji: "💎",
    cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300/40",
  },
  direto: {
    label: "Direto",
    emoji: "🎯",
    cls: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300/40",
  },
};

export interface TitleDraftCacheEntry {
  draft: TitleDraft;
  loadedAt: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trendId: string | null;
  titulo: string;
  estilo: TitleStyle;
  template?: NonNullable<GenerationInfo["template_escolhido"]>;
  idioma?: string;
  /** Cache compartilhado, indexado por `${titulo}::${estilo}`. */
  cache: Map<string, TitleDraftCacheEntry>;
  onCacheUpdate: () => void;
  onSaveDraft?: (draft: TitleDraft) => void;
}

export function TitleDraftModal({
  open,
  onOpenChange,
  trendId,
  titulo,
  estilo,
  template,
  idioma,
  cache,
  onCacheUpdate,
  onSaveDraft,
}: Props) {
  const navigate = useNavigate();
  const cacheKey = `${titulo}::${estilo}`;
  const cached = cache.get(cacheKey)?.draft ?? null;

  const [editTitle, setEditTitle] = useState(titulo);
  const [draft, setDraft] = useState<TitleDraft | null>(cached);
  const gen = useGenerateTitleDraft();

  // Sync state when modal opens for a new title/style
  useEffect(() => {
    if (!open) return;
    setEditTitle(titulo);
    const c = cache.get(cacheKey)?.draft ?? null;
    setDraft(c);
    if (!c && trendId && !gen.isPending) {
      void load(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cacheKey]);

  async function load(force: boolean) {
    if (!trendId) return;
    const sleep = (ms: number) =>
      new Promise<void>((res) => setTimeout(res, ms));
    // Tenta até 3x com backoff progressivo em caso de 429 (rate limit do gateway).
    const delays = [0, 1500, 4000];
    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt]) await sleep(delays[attempt]);
      try {
        const r = await gen.mutateAsync({
          trend_id: trendId,
          titulo: force ? editTitle : titulo,
          estilo,
          template,
          idioma,
        });
        cache.set(cacheKey, { draft: r.draft, loadedAt: Date.now() });
        setDraft(r.draft);
        onCacheUpdate();
        return;
      } catch (e) {
        const msg = (e as Error)?.message ?? "";
        const isRateLimit = /429|rate.?limit|muitas requisi/i.test(msg);
        if (isRateLimit && attempt < delays.length - 1) {
          if (attempt === 0) {
            toast.message("Aguardando IA liberar (rate limit)…");
          }
          continue;
        }
        toast.error(
          isRateLimit
            ? "IA com muitas requisições. Tente novamente em alguns segundos."
            : msg,
        );
        return;
      }
    }
  }

  function handleCopy() {
    if (!draft?.post_completo) return;
    void navigator.clipboard.writeText(draft.post_completo);
    toast.success("Post copiado!");
  }

  function handleSave() {
    if (!draft) return;
    onSaveDraft?.(draft);
    toast.success("Rascunho salvo");
    onOpenChange(false);
  }

  const meta = STYLE_META[estilo];
  const loading = gen.isPending && !draft;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto p-0 data-[state=open]:animate-scale-in">
        <DialogHeader className="space-y-2 border-b p-5 pb-4">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                meta.cls,
              )}
            >
              <span>{meta.emoji}</span> {meta.label}
            </span>
            {gen.isPending && draft && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <RefreshCw className="size-3 animate-spin" /> regerando…
              </span>
            )}
          </div>
          <DialogTitle className="pr-8 text-base font-semibold leading-snug">
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 -mx-2 text-base font-semibold leading-snug hover:border-input focus:border-input focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 p-5">
          {loading ? (
            <div className="space-y-3">
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Sparkles className="size-3.5 animate-pulse text-primary" />
                Gerando rascunho…
              </p>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-8 w-1/2" />
            </div>
          ) : !draft ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Sem rascunho disponível.
              <Button
                variant="outline"
                size="sm"
                className="mt-3 gap-1.5"
                onClick={() => load(false)}
              >
                <Sparkles className="size-3.5" /> Gerar agora
              </Button>
            </div>
          ) : (
            <>
              <DraftBlock emoji="🔥" label="Hook" value={draft.rascunho.hook} />
              <DraftBlock emoji="🧠" label="Contexto" value={draft.rascunho.contexto} />
              <DraftBlock
                emoji="📊"
                label="Desenvolvimento"
                value={draft.rascunho.desenvolvimento}
              />
              <DraftBlock emoji="⚡" label="Insight" value={draft.rascunho.insight} />
              <DraftBlock emoji="📣" label="Call to action" value={draft.rascunho.cta} />

              <div className="space-y-1.5 pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Post completo (editável)
                </p>
                <Textarea
                  value={draft.post_completo}
                  onChange={(e) =>
                    setDraft((d) => (d ? { ...d, post_completo: e.target.value } : d))
                  }
                  rows={8}
                  className="font-mono text-sm"
                />
              </div>
            </>
          )}
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 p-4 backdrop-blur">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => load(true)}
            disabled={gen.isPending || !trendId}
            className="gap-1.5"
          >
            <Pencil className="size-3.5" /> Aplicar título editado
          </Button>
           <AccessControl mode="disable">
             <Button
               variant="outline"
               size="sm"
               onClick={() => load(false)}
               disabled={gen.isPending || !trendId}
               className="gap-1.5"
             >
               <RefreshCw className={cn("size-3.5", gen.isPending && "animate-spin")} />
               Regenerar
             </Button>
           </AccessControl>
           <Button
             variant="outline"
             size="sm"
             onClick={handleCopy}
             disabled={!draft}
             className="gap-1.5"
           >
             <Copy className="size-3.5" /> Copiar
           </Button>
            <AccessControl mode="disable">
              <Button 
                size="sm" 
                disabled={!draft} 
                className="gap-2 bg-amber-500 text-slate-950 hover:bg-amber-600 font-bold"
                onClick={async () => {
                  if (!draft) return;
                  const toastId = toast.loading("Enviando para o Motor...");
                  try {
                    const { useRevisaoHumanaStore } = await import("@/stores/revisaoHumanaStore");
                    const store = useRevisaoHumanaStore.getState();
                    const result = await store.sendToReview({
                      sourceId: `title-draft-${trendId || Date.now()}`,
                      title: editTitle,
                      copy: draft.post_completo,
                      category: "Tendência",
                      format: "Instagram Feed",
                      prompt: `Gerar post baseado no título explorado: ${editTitle}`
                    });
                    if (result.ok) {
                      toast.success("Rascunho criado!", { id: toastId });
                      onOpenChange(false);
                      // Redirect would happen here
                    } else { throw new Error(); }
                  } catch (e) {
                    toast.error("Falha ao enviar.", { id: toastId });
                  }
                }}
              >
                <Zap className="size-4 fill-current" /> Gerar Post
              </Button>
            </AccessControl>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DraftBlock({
  emoji,
  label,
  value,
}: {
  emoji: string;
  label: string;
  value: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {emoji} {label}
      </p>
      <p className="whitespace-pre-wrap rounded-md border bg-muted/30 px-3 py-2 text-sm leading-relaxed">
        {value}
      </p>
    </div>
  );
}
