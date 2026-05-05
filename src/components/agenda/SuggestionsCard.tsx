 import type { Post } from "@/lib/agenda-api";
 import { useGenerationContext, useUpdatePost } from "@/lib/agenda-api";
 import { scoreCaption } from "@/lib/quality-score";
 import type { GenerationContext } from "@/lib/generation-context";
 import {
   Lightbulb,
   AlertTriangle,
   Sparkles,
   Image as ImageIcon
 } from "lucide-react";
 import { CreativeAssetAssistant } from "../acelera/CreativeAssetAssistant";
 import { useMemo } from "react";

 interface Suggestion {
   icon: "warn" | "tip" | "media";
   text: string;
 }
 
 function buildSuggestions(post: Post, ctx: GenerationContext): Suggestion[] {
   const out: Suggestion[] = [];
  const score = scoreCaption(post.caption, post.hashtags);
   score.tips.slice(0, 3).forEach(tip => {
     out.push({ icon: "tip", text: tip.text });
   });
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

 export function SuggestionsCard({ post }: { post: Post }) {
   const ctx = useGenerationContext();
   const suggestions = useMemo(() => buildSuggestions(post, ctx), [post, ctx]);
   const updatePost = useUpdatePost();
 
   const handleRefresh = async () => {
     // Invalidação já acontece via React Query no useGeneratePostImage
   };
 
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

       <CreativeAssetAssistant 
         post={post} 
         onRefresh={handleRefresh}
       />
    </div>
  );
}
