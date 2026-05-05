import type { ReviewItem } from "@/stores/revisaoHumanaStore";
import type { Post, PostType } from "@/lib/agenda-api";
import { useGeneratePostImage, useGenerationContext } from "@/lib/agenda-api";
import { scoreCaption } from "@/lib/quality-score";
import { 
  buildImagePrompt, 
  buildHeygenScript, 
  buildReelsScript, 
  buildCarouselScript 
} from "@/lib/prompt-engine";
import type { GenerationContext } from "@/lib/generation-context";
import {
  Lightbulb,
  AlertTriangle,
  Sparkles,
  Image as ImageIcon,
  Copy,
  Wand2,
  Loader2,
  Video,
  LayoutGrid,
  Flame,
  Zap,
  CheckCircle2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface Suggestion {
  icon: "warn" | "tip" | "media";
  text: string;
}

/**
 * Adapter: Mapeia ReviewItem (draft) para o shape de Post esperado pelo motor
 */
function adaptReviewItemToPost(item: ReviewItem): Post {
  return {
    id: item.id,
    title: item.title,
    caption: item.copy || "",
    hashtags: [], // ReviewItem não tem hashtags no store, apenas blocos/copy
    post_type: (item.format === "Instagram Feed" ? "feed" : item.format === "Carrossel" ? "carousel" : item.format?.toLowerCase() as PostType) || "feed",
    media_url: item.thumbnail || null,
    content_category: (item.category?.toLowerCase() as any) || "educational",
    scheduled_at: item.scheduledFor ? new Date(item.scheduledFor).toISOString() : null,
    timezone: "America/Sao_Paulo",
    user_id: (item as any).userId || "",
    created_at: new Date(item.sentAt).toISOString(),
    updated_at: new Date().toISOString(),
    status: "draft",
    media_type: "image/jpeg" as any,
    quality_score: item.score,
    buffer_post_id: null,
    buffer_profile_id: null,
    error_message: null,
    metadata: null,
    post_series_id: null,
    awaiting_since: null,
  } as any;
}

function buildSuggestions(post: Post, ctx: GenerationContext): Suggestion[] {
  const out: Suggestion[] = [];
  const score = scoreCaption(post.caption, post.hashtags);
  
  for (const tip of score.tips.slice(0, 3)) {
    out.push({ icon: "tip", text: tip });
  }
  
  if (!post.media_url || post.media_url.includes('unsplash')) {
    out.push({ icon: "media", text: "Adicione uma imagem real — rascunhos com mídia própria performam 3x melhor." });
  }
  
  if (post.post_type === "reels" && (!post.media_type || !post.media_type.startsWith("video/"))) {
    out.push({ icon: "warn", text: "Reels precisa de vídeo (9:16). Gere um script abaixo." });
  }

  // Heurística de CTA baseada no contexto
  if (ctx.is_adapted && !post.caption.toLowerCase().includes(ctx.primary_cta.toLowerCase())) {
    out.push({
      icon: "tip",
      text: `CTA ausente! Use seu padrão: "${ctx.primary_cta}"`,
    });
  }

  return out;
}

type CopyKind = "image" | "image_fear" | "heygen" | "reels" | "carousel";

export function DraftAssetGenerator({ item }: { item: ReviewItem }) {
  const ctx = useGenerationContext();
  const post = adaptReviewItemToPost(item);
  const suggestions = buildSuggestions(post, ctx);
  const generateImage = useGeneratePostImage();
  const [copied, setCopied] = useState<CopyKind | null>(null);

  const formatType = post.post_type as PostType;
  const isCarousel = formatType === "carousel";
  const isReels = formatType === "reels";

  async function copyPrompt(kind: CopyKind, ctx: GenerationContext) {
    let text = "";
    let label = "";
    switch (kind) {
      case "image":
        text = buildImagePrompt(post, ctx);
        label = "Prompt de imagem copiado (Nano Banana / Midjourney)";
        break;
      case "image_fear":
        text = buildImagePrompt(post, ctx, "fear_curve");
        label = "Prompt da Curva do Medo copiado";
        break;
      case "heygen":
        text = buildHeygenScript(post, ctx);
        label = "Roteiro HeyGen copiado";
        break;
      case "reels":
        text = buildReelsScript(post, ctx);
        label = "Script de Reels copiado";
        break;
      case "carousel":
        text = buildCarouselScript(post, ctx);
        label = "Roteiro de Carrossel copiado";
        break;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      toast.success(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error("Erro ao acessar área de transferência");
    }
  }

  async function generateNow() {
    try {
      await generateImage.mutateAsync({ post_id: post.id, style_hint: buildImagePrompt(post, ctx) });
      toast.success("Imagem gerada com sucesso!");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      {/* 8. Sugestões de Melhoria */}
      <div className={cn(
        "rounded-xl border p-4 transition-all",
        suggestions.length === 0 
          ? "border-emerald-500/30 bg-emerald-500/5" 
          : "border-amber-500/30 bg-amber-500/5"
      )}>
        <div className={cn(
          "mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider",
          suggestions.length === 0 ? "text-emerald-300" : "text-amber-300"
        )}>
          {suggestions.length === 0 ? <CheckCircle2 className="size-3.5" /> : <Lightbulb className="size-3.5" />}
          {suggestions.length === 0 ? "Otimização Concluída" : `Sugestões de Ajuste (${suggestions.length})`}
        </div>
        
        {suggestions.length === 0 ? (
          <p className="text-[11px] text-emerald-200/70">
            Copy e hashtags validadas pelo scorer de qualidade.
          </p>
        ) : (
          <ul className="space-y-2">
            {suggestions.map((s, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg bg-white/5 p-2 text-[11px]">
                {s.icon === "warn" && <AlertTriangle className="mt-0.5 size-3 text-red-400" />}
                {s.icon === "tip" && <Sparkles className="mt-0.5 size-3 text-amber-400" />}
                {s.icon === "media" && <ImageIcon className="mt-0.5 size-3 text-sky-400" />}
                <span className="text-white/80">{s.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 1. Assistente de Ativos Criativos (Bloco Visual) */}
      <div 
        className="rounded-xl border p-4 shadow-xl transition-all relative overflow-hidden group"
        style={{ 
          borderColor: `${ctx.brand_palette.accent}40`,
          background: `linear-gradient(145deg, ${ctx.brand_palette.primary}CC, ${ctx.brand_palette.secondary}CC)`,
          boxShadow: `0 8px 32px -8px ${ctx.brand_palette.accent}30`
        }}
      >
        <div className="absolute top-0 right-0 p-8 bg-white/5 rounded-full -mr-4 -mt-4 blur-3xl group-hover:bg-white/10 transition-colors" />
        
        <div className="relative z-10">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: ctx.brand_palette.accent }}>
            <Wand2 className="size-4" />
            Assistente de Ativos Criativos
          </div>
          
          <p className="mb-4 text-[11px] leading-relaxed text-white/80">
            Ativos contextuais para <span className="font-semibold text-white">{ctx.company_name}</span> ({ctx.niche}). 
            Foco em <span className="font-semibold capitalize text-white">{formatType}</span>.
          </p>

          <div className="space-y-2">
            {/* 6. Roteiro de Carrossel */}
            {isCarousel && (
              <Button
                type="button"
                size="sm"
                onClick={() => copyPrompt("carousel", ctx)}
                className="w-full h-9 brightness-110 contrast-125 shadow-sm active:scale-95 transition-transform font-bold text-xs"
                style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
              >
                <LayoutGrid className="mr-2 size-3.5" />
                {copied === "carousel" ? "Roteiro Copiado!" : "Gerar Roteiro de 7 Slides"}
              </Button>
            )}

            {/* 5. Script de Reels */}
            {isReels && (
              <Button
                type="button"
                size="sm"
                onClick={() => copyPrompt("reels", ctx)}
                className="w-full h-9 brightness-110 contrast-125 shadow-sm active:scale-95 transition-transform font-bold text-xs"
                style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
              >
                <Video className="mr-2 size-3.5" />
                {copied === "reels" ? "Script Copiado!" : "Gerar Script de Reels (15-30s)"}
              </Button>
            )}

            {/* 2. Prompt de Imagem & 3. Imagem da Tensão */}
            <div className="grid gap-2 grid-cols-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => copyPrompt("image", ctx)}
                className="h-8 border-white/20 bg-white/10 text-[10px] text-white hover:bg-white/20 hover:text-white"
              >
                <Copy className="mr-1.5 size-3" />
                {copied === "image" ? "Copiado!" : "Prompt Imagem"}
              </Button>
              
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => copyPrompt("image_fear", ctx)}
                className="h-8 border-white/20 bg-white/10 text-[10px] text-white hover:bg-white/20 hover:text-white"
              >
                <Flame className="mr-1.5 size-3 text-rose-400" />
                {copied === "image_fear" ? "Copiado!" : "Tensão (Medo)"}
              </Button>
            </div>

            {/* 4. Roteiro HeyGen */}
            {!isReels && !isCarousel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => copyPrompt("heygen", ctx)}
                className="w-full h-8 border-white/20 bg-white/10 text-[10px] text-white hover:bg-white/20 hover:text-white"
              >
                <Zap className="mr-1.5 size-3 text-amber-400" />
                {copied === "heygen" ? "Script HeyGen Copiado!" : "Roteiro para Avatar (AI)"}
              </Button>
            )}

            {/* 7. Gerar imagem agora com IA */}
            <Button
              type="button"
              size="sm"
              onClick={generateNow}
              disabled={generateImage.isPending}
              className="mt-1 w-full h-9 brightness-110 contrast-125 shadow-md active:scale-95 transition-transform font-bold text-xs border-t border-white/10"
              style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
            >
              {generateImage.isPending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 size-4" />
              )}
              {generateImage.isPending ? "Processando Ativos..." : "Gerar Imagem Real Agora"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
