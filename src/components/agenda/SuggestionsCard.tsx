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
   Lock as LockIcon
 } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useState } from "react";

 interface Suggestion {
   icon: "warn" | "tip" | "media";
   text: string;
 }
 
 function buildSuggestions(post: Post, ctx: GenerationContext): Suggestion[] {
   const out: Suggestion[] = [];
  const score = scoreCaption(post.caption, post.hashtags);
  for (const tip of score.tips.slice(0, 3)) {
    out.push({ icon: "tip", text: tip });
  }
  if (!post.media_url) {
    out.push({ icon: "media", text: "Adicione uma imagem ou vídeo — posts com mídia performam melhor." });
  }
  if (post.post_type === "reels" && post.media_type && !post.media_type.startsWith("video/")) {
    out.push({ icon: "warn", text: "Reels precisa de vídeo (preferencialmente 9:16)." });
  }
  if (post.scheduled_at) {
    const when = new Date(post.scheduled_at);
    const hour = Number(
      new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", hour12: false, timeZone: post.timezone }).format(when),
    );
    if (hour < 7 || hour > 22) {
      out.push({
        icon: "warn",
        text: `Horário ${hour}h tem baixo engajamento. Prefira 8-12h ou 18-21h.`,
      });
    }
  }
   // Heurística de CTA baseada no contexto
   if (ctx.is_adapted && !post.caption.toLowerCase().includes(ctx.primary_cta.toLowerCase())) {
     out.push({
       icon: "tip",
       text: `Considere incluir seu CTA padrão: "${ctx.primary_cta}"`,
     });
   }
 
  return out;
}

type CopyKind = "image" | "image_fear" | "heygen" | "reels" | "carousel";

 export function SuggestionsCard({ post }: { post: Post }) {
   const ctx = useGenerationContext();
   const suggestions = buildSuggestions(post, ctx);
   const generateImage = useGeneratePostImage();
  const [copied, setCopied] = useState<CopyKind | null>(null);

  const formatType = (post.post_type ?? "feed") as PostType;
  const isCarousel = formatType === "carousel";
  const isReels = formatType === "reels";

   async function copyPrompt(kind: CopyKind, ctx: GenerationContext) {
    let text = "";
    let label = "";
    switch (kind) {
      case "image":
         text = buildImagePrompt(post, ctx);
        label = "Prompt de imagem copiado — cole no Nano Banana / Midjourney";
        break;
      case "image_fear":
         text = buildImagePrompt(post, ctx, "fear_curve");
        label = "Prompt da Curva do Medo copiado — cole no Nano Banana / Midjourney";
        break;
      case "heygen":
         text = buildHeygenScript(post, ctx);
        label = "Roteiro HeyGen copiado — cole no avatar e ajuste a voz";
        break;
      case "reels":
         text = buildReelsScript(post, ctx);
        label = "Script de Reels copiado (Hook/Body/CTA — 15-30s)";
        break;
      case "carousel":
         text = buildCarouselScript(post, ctx);
         label = "Roteiro do Carrossel copiado (7 slides)";
        break;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      toast.success(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error("Não consegui acessar a área de transferência");
    }
  }

   async function generateNow() {
     try {
       await generateImage.mutateAsync({ post_id: post.id, style_hint: buildImagePrompt(post, ctx) });
       toast.success("Imagem gerada — confira o preview!");
      } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-3">
      {suggestions.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
            <Sparkles className="size-4" />
            Tudo certo!
          </div>
          <p className="mt-1 text-xs text-emerald-700">
            Não encontrei melhorias óbvias. Bom trabalho.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-amber-900">
            <Lightbulb className="size-4" />
            Melhorias sugeridas ({suggestions.length})
          </div>
          <ul className="space-y-2">
            {suggestions.map((s, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg bg-white/70 p-2 text-xs">
                {s.icon === "warn" && <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-red-600" />}
                {s.icon === "tip" && <Sparkles className="mt-0.5 size-3.5 shrink-0 text-amber-600" />}
                {s.icon === "media" && <ImageIcon className="mt-0.5 size-3.5 shrink-0 text-sky-600" />}
                <span className="text-foreground">{s.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

       {/* === Gerador de Ativos Inteligente === */}
       <div 
         className="rounded-xl border p-4 shadow-lg transition-all"
         style={{ 
           borderColor: `${ctx.brand_palette.accent}40`,
           background: `linear-gradient(135deg, ${ctx.brand_palette.primary}, ${ctx.brand_palette.secondary})`,
           boxShadow: `0 4px 24px -8px ${ctx.brand_palette.accent}40`
         }}
       >
         <div className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: ctx.brand_palette.accent }}>
           <Wand2 className="size-4" />
           Assistente de Ativos Criativos
         </div>
         <p className="mb-3 text-[11px] leading-relaxed text-white/80">
           Prompts otimizados para seu nicho (<span className="font-semibold">{ctx.niche}</span>), 
           usando sua identidade visual e adaptados ao formato <span className="font-semibold capitalize">{formatType}</span>.
         </p>

        {/* Bloco condicional por formato */}
         {isCarousel && (
           <AccessControl mode="disable">
             <Button
               type="button"
               size="sm"
                onClick={() => copyPrompt("carousel", ctx)}
                className="mb-2 w-full brightness-110 contrast-125"
                style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
             >
               <LayoutGrid className="mr-1.5 size-3.5" />
               {copied === "carousel" ? "Copiado!" : "Gerar roteiro de 5-7 slides"}
             </Button>
           </AccessControl>
         )}
         {isReels && (
           <AccessControl mode="disable">
             <Button
               type="button"
               size="sm"
                onClick={() => copyPrompt("reels", ctx)}
                className="mb-2 w-full brightness-110 contrast-125"
                style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
             >
               <Video className="mr-1.5 size-3.5" />
               {copied === "reels" ? "Copiado!" : "Gerar script de vídeo (Hook/Body/CTA)"}
             </Button>
           </AccessControl>
         )}

         <div className="grid gap-2 sm:grid-cols-2">
           <AccessControl mode="disable">
             <Button
               type="button"
               size="sm"
               variant="outline"
                onClick={() => copyPrompt("image", ctx)}
                className="w-full border-white/20 bg-white/10 text-white hover:bg-white/20"
             >
               <Copy className="mr-1.5 size-3.5" />
               {copied === "image" ? "Copiado!" : "Prompt de imagem"}
             </Button>
           </AccessControl>
           <AccessControl mode="disable">
             <Button
               type="button"
               size="sm"
               variant="outline"
                onClick={() => copyPrompt("image_fear", ctx)}
                className="w-full border-white/20 bg-white/10 text-white hover:bg-white/20"
             >
               <Flame className="mr-1.5 size-3.5" />
               {copied === "image_fear" ? "Copiado!" : "Imagem da tensão"}
             </Button>
           </AccessControl>
         </div>

         {!isReels && !isCarousel && (
           <AccessControl mode="disable">
             <Button
               type="button"
               size="sm"
               variant="outline"
                onClick={() => copyPrompt("heygen", ctx)}
                className="mt-2 w-full border-white/20 bg-white/10 text-white hover:bg-white/20"
             >
               <Zap className="mr-1.5 size-3.5" />
               {copied === "heygen" ? "Copiado!" : "Roteiro HeyGen (avatar)"}
             </Button>
           </AccessControl>
         )}
 
         <AccessControl mode="disable">
           <Button
             type="button"
             size="sm"
             onClick={generateNow}
             disabled={generateImage.isPending}
              className="mt-2 w-full brightness-110 contrast-125"
              style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
           >
             {generateImage.isPending ? (
               <Loader2 className="mr-1.5 size-3.5 animate-spin" />
             ) : (
               <Sparkles className="mr-1.5 size-3.5" />
             )}
             Gerar imagem agora com IA
           </Button>
         </AccessControl>
      </div>
    </div>
  );
}
