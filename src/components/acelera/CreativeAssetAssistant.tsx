 import type { Post, PostType } from "@/lib/agenda-api";
 import { useGeneratePostImage, useGenerationContext } from "@/lib/agenda-api";
  import { 
    buildImagePrompt, 
    buildHeygenScript, 
    buildReelsScript, 
    buildCarouselScript,
    buildTweetScript,
    buildOverlayScript
  } from "@/lib/prompt-engine";
 import type { GenerationContext } from "@/lib/generation-context";
import {
  Sparkles, Image as ImageIcon, Copy, Wand2, Loader2, Video, LayoutGrid, Flame, Zap, Mail, Calendar, Share2, ClipboardList, AlertCircle, ChevronLeft, ChevronRight, Eye, Info
} from "lucide-react";
 import { Button } from "@/components/ui/button";
 import { toast } from "sonner";
 import { useState } from "react";
 import { cn } from "@/lib/utils";
 import { AccessControl } from "../auth/AccessControl";
 
   type ActionKind = "image" | "image_fear" | "image_tweet" | "image_overlay" | "heygen" | "reels" | "carousel" | "tweet_script" | "overlay_script" | "copy_all" | "email" | "trello" | "schedule" | "image_founder";
 
 interface Props {
   post: Post;
   onRefresh?: () => Promise<void>;
   onSchedule?: () => void;
   variant?: "compact" | "default";
 }
 
 export function CreativeAssetAssistant({ post, onRefresh, onSchedule, variant = "default" }: Props) {
   const ctx = useGenerationContext();
   const generateImage = useGeneratePostImage();
  const [activeAction, setActiveAction] = useState<ActionKind | null>(null);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [currentPrompt, setCurrentPrompt] = useState("");
 
   const formatType = (post.post_type ?? "feed") as PostType;
  const isCarousel = formatType === "carousel";
  const isReels = formatType === "reels";
  const [carouselSlide, setCarouselSlide] = useState(0);
  const carouselTotalSlides = 7;
 
   async function handleAction(kind: ActionKind) {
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
         case "image_tweet":
           text = buildImagePrompt(post, ctx, "tweet");
           label = "Prompt Layout Tweet copiado";
           break;
         case "tweet_script":
           text = buildTweetScript(post, ctx);
           label = "Roteiro de Tweet copiado";
           break;
         case "image_overlay":
           text = buildImagePrompt(post, ctx, "overlay");
           label = "Prompt Texto Sobreposto copiado";
           break;
         case "overlay_script":
           text = buildOverlayScript(post, ctx);
           label = "Roteiro de Sobreposição copiado";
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
       case "image_founder":
         text = buildImagePrompt(post, ctx, "founder_native");
         label = "Prompt Founder Native copiado";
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
         if (onSchedule) {
           onSchedule();
         } else {
           toast.info("Ação de agendamento não configurada para este contexto.");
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
 
     const getImpactScore = (prompt: string) => {
       let score = 50;
       const powerWords = ["cinematic", "luxury", "chiaroscuro", "high-impact", "ultra", "hyper-realistic", "editorial", "obsidian", "gold", "8k"];
       const powerWords = ["cinematic", "luxury", "chiaroscuro", "high-impact", "ultra", "hyper-realistic", "editorial", "obsidian", "gold", "8k", "unposed", "snapshot", "authentic", "chaos"];
       powerWords.forEach(word => {
         if (prompt.toLowerCase().includes(word)) score += 5;
       });
       return Math.min(score, 100);
     };

       async function prepareGeneration(mode: "default" | "tweet" | "overlay" | "founder_native" = "default") {
         const prompt = buildImagePrompt(post, ctx, mode as any);
         setCurrentPrompt(prompt);
         setShowPromptPreview(true);
       }
 
       async function generateNow(mode: "default" | "tweet" | "overlay" | "founder_native" = "default", overridePrompt?: string) {
     try {
        setShowPromptPreview(false);
       await generateImage.mutateAsync({ 
         post_id: post.id, 
           style_hint: overridePrompt || buildImagePrompt(post, ctx, mode as any) 
       });
        toast.success(`${mode === 'default' ? 'Imagem' : mode === 'tweet' ? 'Layout Tweet' : 'Texto Sobreposto'} gerado com sucesso!`);
       if (onRefresh) await onRefresh();
     } catch (e) {
       const msg = (e as Error).message;
       if (msg.includes("not found")) {
         toast.error("Serviço de IA temporariamente indisponível. Verificando Edge Functions...");
       } else {
         toast.error("Erro ao gerar imagem: " + msg);
       }
     }
   }
 
  return (
    <div 
      className={cn(
         "rounded-xl border shadow-xl transition-all relative overflow-hidden group",
         variant === "compact" ? "p-3" : "p-4"
       )}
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
           Assistente de Ativos Criativos
         </div>
         
         <p className="mb-4 text-[11px] leading-relaxed text-white/70">
           Ativos premium para <span className="font-semibold text-white">{ctx.company_name}</span>. 
           Otimizado para <span className="font-semibold capitalize text-white">{formatType}</span>.
         </p>
 
          {/* Preview de Carrossel Slide a Slide */}
          {isCarousel && (
            <div className="mb-4 rounded-xl bg-black/20 p-3 border border-white/5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Preview Carrossel</span>
                <span className="text-[10px] text-white/40">Slide {carouselSlide + 1} de {carouselTotalSlides}</span>
              </div>
              
              <div className="relative aspect-square w-full bg-slate-800 rounded-lg flex flex-col items-center justify-center p-6 text-center overflow-hidden border border-white/10 group/slide">
                {carouselSlide === 0 && (
                  <>
                    <div className="text-xs font-black text-white mb-2 uppercase tracking-tighter line-clamp-3">{(post.title || post.caption.slice(0, 60))}</div>
                    <div className="text-[10px] text-emerald-400 font-bold">Arrasta para entender →</div>
                  </>
                )}
                {carouselSlide > 0 && carouselSlide < carouselTotalSlides - 1 && (
                  <div className="text-[11px] text-white/80 leading-relaxed">
                    {carouselSlide === 1 && "A REALIDADE: Fato relevante sobre " + ctx.niche}
                    {carouselSlide === 2 && "O CUSTO: Consequências de não agir agora."}
                    {carouselSlide === 3 && "QUEBRA DE OBJEÇÃO: O que ninguém te conta."}
                    {carouselSlide === 4 && "SOLUÇÃO: Como resolvemos em 3 passos."}
                    {carouselSlide === 5 && "PROVA: Resultados reais comprovados."}
                  </div>
                )}
                {carouselSlide === carouselTotalSlides - 1 && (
                  <>
                    <div className="text-xs font-black text-white mb-3 uppercase">PRONTO PARA O PRÓXIMO NÍVEL?</div>
                    <div className="bg-emerald-500 text-slate-950 text-[10px] font-bold px-3 py-1.5 rounded-full">{ctx.primary_cta}</div>
                  </>
                )}
                
                <div className="absolute inset-y-0 left-0 flex items-center">
                  <button 
                    onClick={() => setCarouselSlide(s => Math.max(0, s - 1))}
                    className="p-1 bg-black/40 text-white/50 hover:text-white transition-colors rounded-r-lg opacity-0 group-hover/slide:opacity-100"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                </div>
                <div className="absolute inset-y-0 right-0 flex items-center">
                  <button 
                    onClick={() => setCarouselSlide(s => Math.min(carouselTotalSlides - 1, s + 1))}
                    className="p-1 bg-black/40 text-white/50 hover:text-white transition-colors rounded-l-lg opacity-0 group-hover/slide:opacity-100"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
                
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                  {Array.from({ length: carouselTotalSlides }).map((_, i) => (
                    <div key={i} className={cn("size-1 rounded-full transition-all", i === carouselSlide ? "bg-emerald-400 w-3" : "bg-white/20")} />
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {/* 1. Prompt Midjourney / Nano Banana */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleAction("image")}
              className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
            >
               <ImageIcon className="mr-2 size-4 text-sky-400" />
              {activeAction === "image" ? "Copiado!" : "Prompt Midjourney"}
            </Button>
 
            {/* 2. Imagem da Tensão (Medo) */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleAction("image_fear")}
              className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
            >
               <Flame className="mr-2 size-4 text-orange-500" />
              {activeAction === "image_fear" ? "Copiado!" : "Imagem da Tensão"}
            </Button>
            
            {/* 2.1 Tweet Style */}
            <div className="flex flex-col gap-1">
              <Button
                 type="button"
                 size="sm"
                 variant="outline"
                 onClick={() => handleAction("image_tweet")}
                 className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 font-semibold transition-all w-full"
               >
                  <Copy className="mr-2 size-4 text-blue-400" />
                 Prompt Tweet
               </Button>
               <Button
                 type="button"
                 size="sm"
                 variant="ghost"
                 onClick={() => handleAction("tweet_script")}
                 className="h-7 text-[9px] text-white/50 hover:text-white w-full"
               >
                 Roteiro Tweet
               </Button>
            </div>

             {/* 2.2 Overlay Style */}
             <div className="flex flex-col gap-1">
               <Button
                 type="button"
                 size="sm"
                 variant="outline"
                 onClick={() => handleAction("image_overlay")}
                 className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 font-semibold transition-all w-full"
               >
                  <ImageIcon className="mr-2 size-4 text-emerald-400" />
                 Prompt Overlay
               </Button>
               <Button
                 type="button"
                 size="sm"
                 variant="ghost"
                 onClick={() => handleAction("overlay_script")}
                 className="h-7 text-[9px] text-white/50 hover:text-white w-full"
               >
                 Roteiro Overlay
               </Button>
             </div>

             {/* 3. Script Heygen */}
            {!isReels && !isCarousel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleAction("heygen")}
                className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
              >
                 <Zap className="mr-2 size-4 text-amber-400" />
                {activeAction === "heygen" ? "Copiado!" : "Script Heygen"}
              </Button>
            )}
 
            {/* 4. Roteiro de Reels */}
            {isReels && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleAction("reels")}
                className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
              >
                 <Video className="mr-2 size-4 text-rose-400" />
                {activeAction === "reels" ? "Copiado!" : "Roteiro de Reels"}
              </Button>
            )}
 
            {/* 5. Roteiro de Carrossel */}
            {isCarousel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleAction("carousel")}
                className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
              >
                 <LayoutGrid className="mr-2 size-4 text-emerald-400" />
                {activeAction === "carousel" ? "Copiado!" : "Roteiro Carrossel"}
              </Button>
            )}
 
            {/* 6. Copiar Conteúdo */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleAction("copy_all")}
              className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
            >
               <Copy className="mr-2 size-4 text-violet-300" />
              {activeAction === "copy_all" ? "Copiado!" : "Copiar Tudo"}
            </Button>
 
            {/* 7. Enviar por e-mail */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleAction("email")}
              className="h-9 border-white/10 bg-white/5 text-[10px] text-white hover:bg-white/15 hover:text-white font-semibold transition-all"
            >
               <Mail className="mr-2 size-4 text-blue-300" />
              E-mail
            </Button>
 
             {/* 8. Enviar para Trello (Placeholder Futuro) */}
             <div className="relative group/trello">
               <Button
                 type="button"
                 size="sm"
                 variant="outline"
                 disabled
                 className="w-full h-9 border-white/5 bg-white/5 text-[10px] text-white/30 font-semibold cursor-not-allowed opacity-50"
               >
                 <Share2 className="mr-2 size-4 text-sky-300/30" />
                 Trello (Breve)
               </Button>
               <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-900 border border-white/10 text-[9px] px-2 py-1 rounded opacity-0 group-hover/trello:opacity-100 transition-opacity whitespace-nowrap z-20">
                 Integração em desenvolvimento
               </div>
             </div>
 
            {/* 9. Agendar Postagem */}
            {onSchedule && (
              <Button
                type="button"
                size="sm"
                onClick={() => handleAction("schedule")}
                className="h-9 brightness-110 shadow-lg active:scale-95 transition-all font-bold text-[10px]"
                style={{ backgroundColor: ctx.brand_palette.accent, color: ctx.brand_palette.bg }}
              >
                 <Calendar className="mr-2 size-4" />
                Agendar
              </Button>
            )}
          </div>
 
          {/* Preview do Prompt antes da Geração */}
          {showPromptPreview && (
            <div className="mt-4 rounded-xl bg-black/40 p-3 border border-amber-500/30 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Eye className="size-3 text-amber-400" />
                  <span className="text-[10px] font-bold uppercase text-amber-400">Preview da Estratégia Visual</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="text-[9px] text-white/40">Score de Impacto:</div>
                  <div className="text-[10px] font-bold text-emerald-400">{getImpactScore(currentPrompt)}/100</div>
                </div>
              </div>
              
              <textarea 
                value={currentPrompt}
                onChange={(e) => setCurrentPrompt(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-[10px] text-white/80 h-24 mb-3 outline-none focus:border-amber-500/50 transition-colors"
                spellCheck={false}
              />

              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => generateNow("default", currentPrompt)}
                  className="flex-1 h-8 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-[10px]"
                >
                  Confirmar Geração de Impacto
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPromptPreview(false)}
                  className="h-8 text-[10px] text-white/40 hover:text-white"
                >
                  Cancelar
                </Button>
              </div>
              <div className="mt-2 flex items-start gap-1.5 text-[9px] text-white/40 italic">
                <Info className="size-3 shrink-0 mt-0.5" />
                O fallback contextual foi aplicado. Edite o prompt acima para ajustes finos.
              </div>
            </div>
          )}

          {/* Botão de Geração Direta */}
          {!showPromptPreview && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <AccessControl mode="disable">
                <Button
                  type="button"
                  size="sm"
                   onClick={() => prepareGeneration("default")}
                  disabled={generateImage.isPending}
                  className="w-full h-9 brightness-110 shadow-lg active:scale-95 transition-all font-bold text-[10px]"
                  style={{ 
                    backgroundColor: ctx.brand_palette.accent, 
                    color: ctx.brand_palette.bg,
                    boxShadow: `0 4px 12px ${ctx.brand_palette.accent}40`
                  }}
                >
                  {generateImage.isPending ? (
                    <Loader2 className="mr-2 size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 size-3.5" />
                  )}
                   {generateImage.isPending ? "Processando Ativos..." : "Gerar Imagem IA (Padrão)"}
                 </Button>
                </AccessControl>

               <div className="mt-2">
                 <AccessControl mode="disable">
                   <Button
                     type="button"
                     size="sm"
                     variant="outline"
                     onClick={() => prepareGeneration("founder_native")}
                     disabled={generateImage.isPending}
                     className="w-full h-8 border-amber-500/30 bg-amber-500/10 text-[9px] text-amber-200 hover:bg-amber-500/20 hover:text-amber-100 transition-all font-bold"
                   >
                     <Zap className="mr-2 size-3.5" />
                     Gerar Founder Native (Beta)
                   </Button>
                 </AccessControl>
               </div>
 
               <div className="mt-2 grid grid-cols-2 gap-2">
                <AccessControl mode="disable">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => prepareGeneration("tweet")}
                    disabled={generateImage.isPending}
                    className="h-8 border border-white/5 bg-white/5 text-[9px] text-white/60 hover:bg-white/10 hover:text-white transition-all"
                  >
                    Gerar Tweet
                  </Button>
                </AccessControl>
                <AccessControl mode="disable">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => prepareGeneration("overlay") }
                    disabled={generateImage.isPending}
                    className="h-8 border border-white/5 bg-white/5 text-[9px] text-white/60 hover:bg-white/10 hover:text-white transition-all"
                  >
                    Gerar Sobreposto
                  </Button>
                </AccessControl>
              </div>
            </div>
          )}

          <p className="mt-3 text-[8px] text-center text-white/30 uppercase tracking-widest font-medium">
            Processamento via Gemini 2.5 Flash Image (Nano Banana)
          </p>
        </div>
      </div>
    );
  }