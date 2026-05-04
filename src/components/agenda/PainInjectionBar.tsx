import { useState } from "react";
import { Flame, Zap, Drama, Target, Scissors, Lightbulb, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import {
  useRegeneratePost,
  useGenerateHeadlines,
  useUpdatePost,
  type Post,
  type RegenerateHint,
  type RegenerateResult,
} from "@/lib/agenda-api";
import { cn } from "@/lib/utils";

const PAIN_HINTS: { hint: RegenerateHint; label: string; Icon: typeof Flame; tone: string; emoji: string }[] = [
  { hint: "fear_curve", emoji: "💀", label: "Curva do Medo", Icon: Drama, tone: "from-red-600 to-orange-500" },
  { hint: "aggressive", emoji: "⚡", label: "Mais Agressivo", Icon: Zap, tone: "from-orange-500 to-amber-500" },
  { hint: "pain", emoji: "🩸", label: "Aumentar a Dor", Icon: Flame, tone: "from-rose-600 to-red-500" },
  { hint: "direct", emoji: "🎯", label: "Direto e Vendedor", Icon: Target, tone: "from-amber-600 to-yellow-500" },
  { hint: "seller", emoji: "✂️", label: "Menos Bonito", Icon: Scissors, tone: "from-yellow-600 to-amber-500" },
];

const URGENCY_REGEX = /agora|hoje|últim|ultim|vagas|limitad|48h|24h|urgente|antes que|imediat/i;
const INSTITUTIONAL_TERMS = ["solução", "atendimento", "serviço", "qualidade", "profissional", "excelência"];

function detectHeuristics(post: Post): { tone: "amber" | "rose"; message: string } | null {
  const text = `${post.title ?? ""} ${post.caption ?? ""}`.toLowerCase();
  if (!URGENCY_REGEX.test(text)) {
    return {
      tone: "amber",
      message: "Faltou gatilho de urgência — clique em Mais Agressivo.",
    };
  }
  const institutionalCount = INSTITUTIONAL_TERMS.reduce(
    (n, term) => n + (text.match(new RegExp(term, "gi"))?.length ?? 0),
    0,
  );
  if (institutionalCount >= 3) {
    return {
      tone: "rose",
      message: "Tom institucional — clique em Aumentar a Dor.",
    };
  }
  return null;
}

export function PainInjectionBar({
  post,
  onRegenerated,
  compact = false,
}: {
  post: Post;
  /** Chamado quando a IA termina de regenerar — abra o CompareDialog com o resultado. */
  onRegenerated: (result: RegenerateResult) => void;
  /** Versão compacta para listas (Rascunhos): título menor, sem chips de heurística enormes. */
  compact?: boolean;
}) {
  const regen = useRegeneratePost();
  const headlines = useGenerateHeadlines();
  const updatePost = useUpdatePost();
  const [activeHint, setActiveHint] = useState<RegenerateHint | null>(null);
  const [headlineList, setHeadlineList] = useState<string[]>([]);
  const [headlinesOpen, setHeadlinesOpen] = useState(false);

  const heuristic = detectHeuristics(post);

  async function doRegen(hint: RegenerateHint) {
    setActiveHint(hint);
    try {
      const r = await regen.mutateAsync({ post_id: post.id, hint });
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
      // CRÍTICO: força status draft + scheduled_at null para evitar disparo enquanto experimenta tons.
      await updatePost.mutateAsync({
        id: post.id,
        patch:
          post.status === "draft"
            ? { title: h }
            : { title: h, status: "draft", scheduled_at: null, pending_approval: false },
      });
      toast.success("Título atualizado");
      setHeadlinesOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="rounded-lg border border-[#C9A227]/30 bg-gradient-to-r from-[#0A1F44]/5 via-[#C9A227]/5 to-[#0A1F44]/5 p-2">
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#0A1F44] dark:text-[#C9A227]">
          <Flame className="size-3 text-rose-600" />
           {compact ? "Impacto de Conversão" : "Refinar para conversão (Impacto de Conversão)"}
        </p>
        {heuristic && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              heuristic.tone === "amber"
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-400",
            )}
          >
            💡 {heuristic.message}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PAIN_HINTS.map(({ hint, label, Icon, tone, emoji }) => {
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
              {compact ? `${emoji} ${label}` : label}
            </Button>
          );
        })}

        <Popover open={headlinesOpen} onOpenChange={setHeadlinesOpen}>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              onClick={loadHeadlines}
              disabled={headlines.isPending}
              className="h-7 border-[#C9A227]/40 text-[11px] font-semibold text-[#0A1F44] hover:bg-[#C9A227]/10 dark:text-[#C9A227]"
            >
              {headlines.isPending ? (
                <Loader2 className="mr-1 size-3 animate-spin" />
              ) : (
                <Lightbulb className="mr-1 size-3" />
              )}
              💡 3 Hooks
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
               <span className="mr-1.5 inline-flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">
                 {i + 1}
               </span>
                {h}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
