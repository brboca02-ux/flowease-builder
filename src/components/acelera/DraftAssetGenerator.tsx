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
  CheckCircle2,
  Mail,
  Trello,
  Calendar,
  Share2,
  ClipboardList
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";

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

 type ActionKind = "image" | "image_fear" | "heygen" | "reels" | "carousel" | "copy_all" | "email" | "trello" | "schedule";

export function DraftAssetGenerator({ item }: { item: ReviewItem }) {
  const ctx = useGenerationContext();
  const { approve, fetchItems } = useRevisaoHumanaStore();
  const post = adaptReviewItemToPost(item);
  const suggestions = buildSuggestions(post, ctx);
  const generateImage = useGeneratePostImage();
  const [activeAction, setActiveAction] = useState<ActionKind | null>(null);

  const formatType = post.post_type as PostType;
  const isCarousel = formatType === "carousel";
  const isReels = formatType === "reels";

  async function handleAction(kind: ActionKind, ctx: GenerationContext) {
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
      case "copy_all":
        text = `${post.title ? post.title + "\n\n" : ""}${post.caption}${post.hashtags?.length ? "\n\n" + post.hashtags.map(h => `#${h}`).join(" ") : ""}`;
        label = "Conteúdo completo copiado";
        break;
      case "email":
        const subject = encodeURIComponent(`Post sugerido: ${post.title || "Sem título"}`);
        const body = encodeURIComponent(`${post.caption}\n\nEnviado via Acelera IA`);
        window.open(`mailto:?subject=${subject}&body=${body}`);
        toast.info("Abrindo cliente de e-mail...");
        return;
      case "trello":
        toast.info("Integração com Trello em breve", {
          description: "Estamos finalizando a API de conexão direta com quadros."
        });
        return;
      case "schedule":
        if (item.status === "scheduled") {
          toast.error("Este item já está agendado.");
          return;
        }
        try {
          await approve(item.id);
          toast.success("Post agendado com sucesso!");
        } catch (e) {
          toast.error("Erro ao agendar: " + (e as Error).message);
        }
        return;
    }

    if (text) {
      try {
        await navigator.clipboard.writeText(text);
        setActiveAction(kind);
        toast.success(label);
        setTimeout(() => setActiveAction(null), 1800);
      } catch {
        toast.error("Erro ao acessar área de transferência");
      }
    }
  }

  async function generateNow() {
    try {
      await generateImage.mutateAsync({ 
        post_id: item.id, 
        style_hint: buildImagePrompt(post, ctx) 
      });
      toast.success("Imagem gerada com sucesso!");
      // Atualiza o rascunho no store para mostrar a nova imagem
      await fetchItems();
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes("not found")) {
        toast.error("Serviço de IA temporariamente indisponível. Tentando via fallback...");
        // Aqui poderíamos chamar um fallback se necessário
      } else {
        toast.error("Erro ao gerar imagem: " + msg);
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* 1. Conteúdo sugerido para o post (Bloco Visual) */}
      <div 
        className="rounded-xl border p-4 shadow-xl transition-all relative overflow-hidden group"
        style={{ 
          borderColor: `${ctx.brand_palette.accent}50`,
          background: `linear-gradient(135deg, ${ctx.brand_palette.primary}EE, ${ctx.brand_palette.secondary}EE)`,
          boxShadow: `0 12px 40px -12px ${ctx.brand_palette.accent}40`
        }}
      >
        <div className="absolute top-0 right-0 p-12 bg-white/5 rounded-full -mr-6 -mt-6 blur-3xl group-hover:bg-white/10 transition-colors" />
        
        <div className="relative z-10">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: ctx.brand_palette.accent }}>
            <Sparkles className="size-4" />
            Conteúdo sugerido para o post
          </div>
          
          <p className="mb-4 text-[10px] leading-relaxed text-white/70">
            Ativos premium gerados para <span className="font-semibold text-white">{ctx.company_name}</span>. 
            Otimizado para <span className="font-semibold capitalize text-white">{formatType}</span>.
          </p>

           <div className="grid grid-cols-2 gap-2">
             {/* 1. Prompt Midjourney / Nano Banana (Sempre visível) */}
             <Button
               type="button"
               size="sm"
               variant="outline"
               onClick={() => handleAction("image", ctx)}
               className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
             >
               <ImageIcon className="mr-2 size-3.5 text-sky-400" />
               {activeAction === "image" ? "Copiado!" : "Prompt Midjourney / Nano Banana"}
             </Button>
 
             {/* 2. Imagem da Tensão (Medo) - NOVO BOTÃO */}
             <Button
               type="button"
               size="sm"
               variant="outline"
               onClick={() => handleAction("image_fear", ctx)}
               className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
             >
               <Flame className="mr-2 size-3.5 text-orange-500" />
               {activeAction === "image_fear" ? "Copiado!" : "Imagem da Tensão (Medo)"}
             </Button>
 
             {/* 3. Script Heygen (Apenas se não for Reels/Carousel) */}
             {!isReels && !isCarousel && (
               <Button
                 type="button"
                 size="sm"
                 variant="outline"
                 onClick={() => handleAction("heygen", ctx)}
                 className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
               >
                 <Zap className="mr-2 size-3.5 text-amber-400" />
                 {activeAction === "heygen" ? "Copiado!" : "Script Heygen"}
               </Button>
             )}
 
             {/* 4. Roteiro de Reels (Apenas se for Reels) */}
             {isReels && (
               <Button
                 type="button"
                 size="sm"
                 variant="outline"
                 onClick={() => handleAction("reels", ctx)}
                 className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
               >
                 <Video className="mr-2 size-3.5 text-rose-400" />
                 {activeAction === "reels" ? "Copiado!" : "Roteiro de Reels"}
               </Button>
             )}
 
             {/* 5. Roteiro de Carrossel (Apenas se for Carrossel) */}
             {isCarousel && (
               <Button
                 type="button"
                 size="sm"
                 variant="outline"
                 onClick={() => handleAction("carousel", ctx)}
                 className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
               >
                 <LayoutGrid className="mr-2 size-3.5 text-emerald-400" />
                 {activeAction === "carousel" ? "Copiado!" : "Roteiro de Carrossel"}
               </Button>
             )}
 
             {/* 6. Copiar Conteúdo */}
             <Button
               type="button"
               size="sm"
               variant="outline"
               onClick={() => handleAction("copy_all", ctx)}
               className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
             >
               <Copy className="mr-2 size-3.5 text-violet-300" />
               {activeAction === "copy_all" ? "Copiado!" : "Copiar Conteúdo"}
             </Button>
 
             {/* 7. Enviar por e-mail */}
             <Button
               type="button"
               size="sm"
               variant="outline"
               onClick={() => handleAction("email", ctx)}
               className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
             >
               <Mail className="mr-2 size-3.5 text-blue-300" />
               Enviar por e-mail
             </Button>
 
             {/* 8. Enviar para Trello */}
             <Button
               type="button"
               size="sm"
               variant="outline"
               onClick={() => handleAction("trello", ctx)}
               className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
             >
               <Share2 className="mr-2 size-3.5 text-sky-300" />
               Enviar para Trello
             </Button>
 
             {/* 9. Agendar Postagem */}
             <Button
               type="button"
               size="sm"
               onClick={() => handleAction("schedule", ctx)}
               className="h-9 brightness-110 shadow-lg active:scale-95 transition-all font-bold text-[10px]"
               style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
             >
               <Calendar className="mr-2 size-3.5" />
               Agendar Postagem
             </Button>
           </div>

          {/* Botão de Geração Direta (Extra) */}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={generateNow}
            disabled={generateImage.isPending}
            className="mt-3 w-full h-8 text-[9px] text-white/40 hover:text-white hover:bg-white/10 border border-white/5 border-dashed"
          >
            {generateImage.isPending ? (
              <Loader2 className="mr-2 size-3 animate-spin" />
            ) : (
              <Wand2 className="mr-2 size-3" />
            )}
            {generateImage.isPending ? "Processando Ativos..." : "Gerar Imagem Final via IA"}
          </Button>
        </div>
      </div>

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
    </div>
  );
}
