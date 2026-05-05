import { useEffect, useState } from "react";
import { Wand2, ThumbsUp, ThumbsDown, Check, X, Sparkles, AlertTriangle, Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  buildCTAVariants,
  buildHashtagVariants,
  recordCTAUsage,
  recordVariationFeedback,
  tierClasses,
  tierLabel,
  type Objective,
  type Variant,
  type VariantPair,
} from "@/lib/validation-intelligence";

interface Props {
  draftId: string;
  type: "cta" | "hashtags";
  copy: string;
  category: string;
  objective?: Objective;
  postScore?: number;
  onApply: (nextCopy: string, applied: { type: string; variant: Variant }) => Promise<void> | void;
  text: string; // mensagem original da sugestão
  icon: "warn" | "tip" | "media";
}

export function AdaptiveSuggestionItem({
  draftId,
  type,
  copy,
  category,
  objective,
  postScore,
  onApply,
  text,
  icon,
}: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pair, setPair] = useState<VariantPair | null>(null);
  const [selected, setSelected] = useState<"A" | "B">("A");
  const [userId, setUserId] = useState<string | undefined>();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id));
  }, []);

  async function loadVariants() {
    setLoading(true);
    try {
      const p =
        type === "cta"
          ? await buildCTAVariants(copy, objective, userId)
          : await buildHashtagVariants(copy, category, userId);
      // pré-seleciona o de maior impacto
      setSelected(p.a.impact.score >= p.b.impact.score ? "A" : "B");
      setPair(p);
      setOpen(true);
    } catch (e) {
      toast.error("Falha ao gerar variações");
    } finally {
      setLoading(false);
    }
  }

  async function handleAccept() {
    if (!pair) return;
    const v = selected === "A" ? pair.a : pair.b;
    const nextCopy = `${copy.trim()}\n\n${v.content}`;
    await onApply(nextCopy, { type, variant: v });

    if (userId) {
      await recordVariationFeedback({
        userId,
        draftId,
        type,
        variant: v,
        chosen: true,
      });
      // registra a não escolhida como exposição
      const other = selected === "A" ? pair.b : pair.a;
      await recordVariationFeedback({
        userId,
        draftId,
        type,
        variant: other,
        chosen: false,
      });
      if (type === "cta") {
        await recordCTAUsage(userId, v.content, objective, postScore);
      }
    }
    setOpen(false);
  }

  async function handleThumb(thumbs: 1 | -1, target: Variant) {
    if (!userId) return;
    await recordVariationFeedback({
      userId,
      draftId,
      type,
      variant: target,
      chosen: false,
      thumbs,
    });
    toast.success(thumbs === 1 ? "Feedback positivo registrado" : "Feedback negativo registrado");
  }

  if (!open) {
    return (
      <li className="group flex items-start justify-between gap-2 rounded-lg bg-white/5 p-2 text-[11px] transition-colors hover:bg-white/10">
        <div className="flex items-start gap-2">
          {icon === "warn" && <AlertTriangle className="mt-0.5 size-3 text-red-400" />}
          {icon === "tip" && <Sparkles className="mt-0.5 size-3 text-amber-400" />}
          {icon === "media" && <ImageIcon className="mt-0.5 size-3 text-sky-400" />}
          <span className="text-white/80">{text}</span>
        </div>
        <button
          onClick={loadVariants}
          disabled={loading}
          className="flex shrink-0 items-center gap-1 rounded bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-300 transition-all hover:bg-amber-500/40 disabled:opacity-50"
        >
          <Wand2 className="size-3" />
          {loading ? "Gerando..." : "Ver A/B"}
        </button>
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-[11px]">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-bold uppercase tracking-wider text-amber-200">
          A/B {type === "cta" ? "CTA" : "Hashtags"} — escolha antes de aplicar
        </div>
        <button
          onClick={() => setOpen(false)}
          className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"
          aria-label="Fechar"
        >
          <X className="size-3" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {pair && [pair.a, pair.b].map((v) => {
          const isSel = selected === v.label;
          return (
            <div
              key={v.label}
              onClick={() => setSelected(v.label)}
              className={cn(
                "cursor-pointer rounded-lg border p-2 transition-all",
                isSel
                  ? "border-amber-400 bg-amber-500/10 ring-1 ring-amber-400"
                  : "border-white/10 bg-white/5 hover:bg-white/10",
              )}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-bold text-white/70">Variação {v.label}</span>
                <div className="flex items-center gap-1">
                  <span
                    className={cn(
                      "rounded border px-1.5 py-0.5 text-[9px] font-bold",
                      tierClasses(v.impact.tier),
                    )}
                    title={v.impact.factors.map((f) => `${f.label}: ${f.weight > 0 ? "+" : ""}${f.weight}`).join("\n")}
                  >
                    {v.impact.score} · {tierLabel(v.impact.tier)}
                  </span>
                </div>
              </div>
              <div className="text-white/85 break-words">{v.content}</div>
              <div className="mt-2 flex items-center gap-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleThumb(1, v);
                  }}
                  className="rounded p-1 text-emerald-300 hover:bg-emerald-500/20"
                  aria-label="Curtir"
                >
                  <ThumbsUp className="size-3" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleThumb(-1, v);
                  }}
                  className="rounded p-1 text-rose-300 hover:bg-rose-500/20"
                  aria-label="Não curtir"
                >
                  <ThumbsDown className="size-3" />
                </button>
                <details className="ml-auto text-[9px] text-white/50">
                  <summary className="cursor-pointer hover:text-white/80">por quê?</summary>
                  <ul className="mt-1 space-y-0.5">
                    {v.impact.factors.map((f, i) => (
                      <li key={i}>
                        {f.label}: {f.weight > 0 ? "+" : ""}{f.weight}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[10px] text-white/60">
          Override manual: nada é aplicado até você confirmar.
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setOpen(false)}
            className="rounded bg-white/10 px-2 py-1 text-[10px] font-bold text-white/80 hover:bg-white/20"
          >
            Recusar
          </button>
          <button
            onClick={handleAccept}
            className="flex items-center gap-1 rounded bg-emerald-500/30 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/50"
          >
            <Check className="size-3" />
            Aplicar variação {selected}
          </button>
        </div>
      </div>
    </li>
  );
}