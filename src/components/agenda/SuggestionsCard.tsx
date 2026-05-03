import type { Post, PostType } from "@/lib/agenda-api";
import { useGeneratePostImage } from "@/lib/agenda-api";
import { scoreCaption } from "@/lib/quality-score";
import {
  buildImagePrompt,
  buildHeygenScript,
  buildReelsScript,
  buildCarouselScript,
} from "@/lib/dsv-prompts";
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

const URGENCY_REGEX = /agora|hoje|últim|vagas|limitad|48h|urgente|antes que/i;
const NEUTRAL_WORDS = /(solução|atendimento|serviço|profissional|qualidade)/gi;

function buildSuggestions(post: Post): Suggestion[] {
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
  // Heurística DSV: falta urgência
  if (!URGENCY_REGEX.test(post.caption)) {
    out.push({
      icon: "tip",
      text: "Faltou gatilho de urgência. Tente 'Vagas limitadas para abril' ou 'Antes que o bloqueio aconteça'.",
    });
  }
  // Heurística DSV: tom institucional demais
  const neutralCount = (post.caption.match(NEUTRAL_WORDS) ?? []).length;
  if (neutralCount >= 3) {
    out.push({
      icon: "warn",
      text: "Tom muito institucional. Use 'Aumentar a dor' para reescrever com impacto psicológico.",
    });
  }
  return out;
}

type CopyKind = "image" | "image_fear" | "heygen" | "reels" | "carousel";

export function SuggestionsCard({ post }: { post: Post }) {
  const suggestions = buildSuggestions(post);
  const generateImage = useGeneratePostImage();
  const [copied, setCopied] = useState<CopyKind | null>(null);

  const formatType = (post.post_type ?? "feed") as PostType;
  const isCarousel = formatType === "carousel";
  const isReels = formatType === "reels";

  async function copyPrompt(kind: CopyKind) {
    let text = "";
    let label = "";
    switch (kind) {
      case "image":
        text = buildImagePrompt(post);
        label = "Prompt de imagem copiado — cole no Nano Banana / Midjourney";
        break;
      case "image_fear":
        text = buildImagePrompt(post, "fear_curve");
        label = "Prompt da Curva do Medo copiado — cole no Nano Banana / Midjourney";
        break;
      case "heygen":
        text = buildHeygenScript(post);
        label = "Roteiro HeyGen copiado — cole no avatar e ajuste a voz";
        break;
      case "reels":
        text = buildReelsScript(post);
        label = "Script de Reels copiado (Hook/Body/CTA — 15-30s)";
        break;
      case "carousel":
        text = buildCarouselScript(post);
        label = "Roteiro do Carrossel copiado (7 slides DSV)";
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
      await generateImage.mutateAsync({ post_id: post.id, style_hint: buildImagePrompt(post) });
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

      {/* === Gerador de Ativos de Elite DSV === */}
      <div className="rounded-xl border border-[#C9A227]/40 bg-gradient-to-br from-[#0A1F44] via-[#0F2855] to-[#0A1F44] p-4 shadow-[0_4px_24px_-8px_rgba(201,162,39,0.35)]">
        <div className="mb-2 flex items-center gap-2 text-sm font-bold text-[#C9A227]">
          <Wand2 className="size-4" />
          Gerar ativo de elite (DSV)
        </div>
        <p className="mb-3 text-[11px] leading-relaxed text-white/70">
          Prompts pré-formatados na paleta{" "}
          <span className="font-semibold text-[#C9A227]">Azul Marinho + Dourado</span>, adaptados ao formato{" "}
          <span className="font-semibold capitalize text-[#C9A227]">{formatType}</span>.
        </p>

        {/* Bloco condicional por formato */}
         {isCarousel && (
           <AccessControl mode="disable">
             <Button
               type="button"
               size="sm"
               onClick={() => copyPrompt("carousel")}
               className="mb-2 w-full bg-[#C9A227] text-[#0A1F44] hover:bg-[#d4b658]"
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
               onClick={() => copyPrompt("reels")}
               className="mb-2 w-full bg-[#C9A227] text-[#0A1F44] hover:bg-[#d4b658]"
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
               onClick={() => copyPrompt("image")}
               className="w-full border-[#C9A227]/40 bg-white/5 text-white hover:bg-[#C9A227]/15 hover:text-[#C9A227]"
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
               onClick={() => copyPrompt("image_fear")}
               className="w-full border-[#C9A227]/40 bg-white/5 text-white hover:bg-[#C9A227]/15 hover:text-[#C9A227]"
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
               onClick={() => copyPrompt("heygen")}
               className="mt-2 w-full border-[#C9A227]/40 bg-white/5 text-white hover:bg-[#C9A227]/15 hover:text-[#C9A227]"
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
             className="mt-2 w-full bg-[#C9A227] text-[#0A1F44] hover:bg-[#d4b658]"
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
