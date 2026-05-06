 import type { ReviewItem } from "@/stores/revisaoHumanaStore";
 import type { Post, PostType } from "@/lib/agenda-api";
 import { useGenerationContext, useGeneratePostImage } from "@/lib/agenda-api";
 import { scoreCaption } from "@/lib/quality-score";
 import {
   Lightbulb,
   AlertTriangle,
   Sparkles,
   Image as ImageIcon,
    CheckCircle2,
    Wand2
  } from "lucide-react";
 import { toast } from "sonner";
 import { useMemo, useState, useEffect } from "react";
 import { cn } from "@/lib/utils";
 import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";
 import { CreativeAssetAssistant } from "./CreativeAssetAssistant";
 import { suggestQuestion, suggestCTA, generateHashtags } from "@/lib/creative-analysis";
import { supabase } from "@/integrations/supabase/client";
 import { AdaptiveSuggestionItem } from "./AdaptiveSuggestionItem";
 import { ObjectiveControlPanel } from "./ObjectiveControlPanel";
 import { EditorialDNAPanel } from "./EditorialDNAPanel";
 import { dnaEngine } from "@/lib/dna-engine";
 import { useAuth } from "@/lib/auth";
 import { 
    OBJECTIVES, 
    type Objective, 
    type Intensity, 
    composeObjectiveDraft,
    buildObjectiveImagePrompt,
    validateCoherence,
    type LibraryEntry,
     checkSemanticSimilarity
   } from "@/lib/objective-engine";
 
 
 import { TipType } from "@/lib/quality-score";
 
 interface Suggestion {
   icon: "warn" | "tip" | "media";
   text: string;
   type?: TipType | "media";
 }
 
 /**
  * Adapter: Mapeia ReviewItem (draft) para o shape de Post esperado pelo motor
  */
 export function adaptReviewItemToPost(item: ReviewItem): Post {
   return {
     id: item.id,
     title: item.title,
     caption: item.copy || "",
     hashtags: [], 
      post_type: (item.format === "Instagram Feed" ? "feed" : item.format === "Carrossel" ? "carousel" : (item.format === "Tweet Style" || item.format === "Overlay Style") ? "feed" : (item.format?.toLowerCase() as PostType)) || "feed",
      media_url: (!item.thumbnail || item.thumbnail.includes('unsplash')) ? null : item.thumbnail,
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
 
function buildSuggestions(post: Post, ctx: any, item: ReviewItem): Suggestion[] {
   const out: Suggestion[] = [];
   const score = scoreCaption(post.caption, post.hashtags || []);
   
   for (const tip of score.tips.slice(0, 3)) {
     out.push({ icon: "tip", text: tip.text, type: tip.type });
   }
   
   if (!post.media_url || post.media_url.includes('unsplash')) {
     out.push({ icon: "media", text: "Adicione uma imagem real — rascunhos com mídia própria performam 3x melhor.", type: "media" });
   }
   
   if (post.post_type === "reels" && (!post.media_type || !post.media_type.startsWith("video/"))) {
     out.push({ icon: "warn", text: "Reels precisa de vídeo (9:16). Gere um script abaixo.", type: "media" });
   }
 
    const hasCTA = /comente|salve|compartilhe|clique|link|direct/i.test(post.caption);
    if (!hasCTA) {
      out.push({ icon: "tip", text: "Gere um CTA automático para aumentar a conversão.", type: "cta" });
   }

    const hashtagCount = (post.caption.match(/#/g) || []).length;
    if (hashtagCount < 8) {
      out.push({ icon: "tip", text: "Adicione 8-15 hashtags estratégicas.", type: "hashtags" });
    }

    // Validação de Inconsistência (Copy vs CTA vs Imagem)
    const isEducational = post.content_category === 'educational';
    const hasSalesCTA = /compre|garanta|vaga|oferta/i.test(post.caption);
    if (isEducational && hasSalesCTA) {
      out.push({ icon: "warn", text: "Inconsistência: Post educativo com CTA de venda agressiva.", type: "structure" });
    }

    const isTweetStyle = post.post_type === 'feed' && item.format === 'Tweet Style';
    if (isTweetStyle && post.caption.length > 280) {
      out.push({ icon: "warn", text: "Layout Tweet: Copy longa demais para o formato visual.", type: "structure" });
    }

    // Validação de Coerência antes do agendamento
    const hasUrgencyInCopy = /\b(agora|hoje|último|vagas)\b/i.test(post.caption);
    if (hasUrgencyInCopy && (!post.media_url || post.media_url.includes('unsplash'))) {
      out.push({ icon: "warn", text: "Incoerência: Copy com urgência, mas imagem ainda é genérica.", type: "media" });
    }
 
   return out;
 }
 
 export function DraftAssetGenerator({ item }: { item: ReviewItem }) {
   const ctx = useGenerationContext();
    const { approve, fetchItems, updateCopy } = useRevisaoHumanaStore();
    const generateImage = useGeneratePostImage();
  const post = useMemo(() => adaptReviewItemToPost(item), [item]);
   const suggestions = useMemo(() => buildSuggestions(post, ctx, item), [post, ctx, item]);
    const [isApplying, setIsApplying] = useState<string | null>(null);
       const [objective, setObjective] = useState<'authority' | 'sales' | 'social_proof' | 'polemic' | 'founder_native' | undefined>(undefined);
      const [showPreview, setShowPreview] = useState(false);
     const [strategicObjective, setStrategicObjective] = useState<Objective | null>(null);
     const [intensity, setIntensity] = useState<Intensity>(2);
    const [injectHuman, setInjectHuman] = useState(false);
    const [currentDraft, setCurrentDraft] = useState<any>(null);
 
    const { user } = useAuth();
     const [dna, setDna] = useState<any>(null);
     const [similarityScore, setSimilarityScore] = useState(0);
 
     useEffect(() => {
       if (typeof window !== 'undefined') {
         const raw = localStorage.getItem('acelera:objective-history:v1');
         const history = raw ? JSON.parse(raw) : [];
         const check = checkSemanticSimilarity(item.copy || "", history);
         setSimilarityScore(check.score);
       }
     }, [item.copy]);
 
     useEffect(() => {
      if (user) {
        dnaEngine.getDNA(user.id).then(setDna);
      }
    }, [user]);

    const coherence = useMemo(() => {
      if (!strategicObjective) return undefined;
      return validateCoherence({
        objective: strategicObjective,
        copy: item.copy || "",
        scene: OBJECTIVES[strategicObjective].visualScene,
        profileComplete: ctx.is_adapted,
      });
    }, [strategicObjective, item.copy, ctx.is_adapted]);
 
    const currentPrompt = useMemo(() => {
      if (!strategicObjective) return undefined;
      return buildObjectiveImagePrompt({
        objective: strategicObjective,
        intensity,
        headline: item.title || "",
        niche: item.category || ctx.niche || "",
        brand: ctx.company_name || "",
        paletteAccent: ctx.brand_palette?.accent || "#C9A84C",
        paletteBg: ctx.brand_palette?.bg || "#0a0a0a",
        aspect: "4:5",
        injectHumanTexture: injectHuman,
        dna,
      });
    }, [strategicObjective, intensity, item.title, item.category, ctx, injectHuman, dna]);
 
    const logPostEvent = async (type: string, payload: any) => {
      if (!user) return;
      try {
        await supabase.from('post_events').insert({
          post_id: item.id,
          user_id: user.id,
          event_type: type as any,
          payload
        });
      } catch (err) {
        console.error("Erro ao logar evento:", err);
      }
    };

     const handleCarouselEdit = (newScript: any[]) => {
       setCurrentDraft((prev: any) => ({
         ...prev,
         carousel: newScript
       }));
       logPostEvent('carousel_edit', { slides: newScript });
     };

     const handleApplyObjective = async () => {
       if (!strategicObjective) return;
       setIsApplying("objective");
       try {
         const draft = composeObjectiveDraft({
           objective: strategicObjective,
           intensity,
           body: item.copy || "",
           format: post.post_type === "carousel" ? "carousel" : "feed",
           niche: item.category || "negócios",
           injectHuman,
          dna,
         });
         
         setCurrentDraft(draft);
         setShowPreview(true);

          await logPostEvent('apply_objective', {
            objective: strategicObjective,
            intensity,
            draft_summary: draft.fullCopy.slice(0, 100)
          });
         
         if (post.post_type !== "carousel") {
           await updateCopy(item.id, draft.fullCopy);
         }

         toast.success("Estratégia aplicada! Revise o preview.");
       } catch (e) {
         toast.error("Erro ao aplicar estratégia.");
       } finally {
         setIsApplying(null);
       }
     };
 
   const handleApplySuggestion = async (type: string) => {
     setIsApplying(type);
     try {
       let nextCopy = item.copy || "";
       
        if (type === "question") {
          const q = suggestQuestion(nextCopy);
          nextCopy = `${nextCopy.trim()}\n\n${q}`;
        } else if (type === "cta") {
          const cta = suggestCTA(nextCopy, objective);
          nextCopy = `${nextCopy.trim()}\n\n${cta}`;
        } else if (type === "hashtags") {
         const tags = generateHashtags(nextCopy, item.category || "");
         nextCopy = `${nextCopy.trim()}\n\n${tags.join(" ")}`;
       } else if (type === "structure") {
         nextCopy = nextCopy.split(". ").join(".\n\n");
       } else if (type === "hook") {
          nextCopy = `🚀 ${nextCopy}`;
       }
 
       await updateCopy(item.id, nextCopy);
       toast.success("Sugestão aplicada!");
     } catch (e) {
       toast.error("Falha ao aplicar sugestão.");
     } finally {
       setIsApplying(null);
     }
   };
 
   const handleSchedule = async () => {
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
   };
 
   const fixableSuggestions = suggestions.filter(s => s.type && ["question", "cta", "hashtags", "structure", "hook"].includes(s.type));
 
   const handleFixAll = async () => {
     setIsApplying("all");
     try {
       let nextCopy = item.copy || "";
       
       for (const s of fixableSuggestions) {
         if (s.type === "question") {
           const q = suggestQuestion(nextCopy);
           nextCopy = `${nextCopy.trim()}\n\n${q}`;
         } else if (s.type === "cta") {
           const cta = suggestCTA(nextCopy);
           nextCopy = `${nextCopy.trim()}\n\n${cta}`;
         } else if (s.type === "hashtags") {
           const tags = generateHashtags(nextCopy, item.category || "");
           nextCopy = `${nextCopy.trim()}\n\n${tags.join(" ")}`;
         } else if (s.type === "structure") {
           nextCopy = nextCopy.split(". ").join(".\n\n");
         } else if (s.type === "hook") {
           nextCopy = `🚀 ${nextCopy}`;
         }
       }
 
       await updateCopy(item.id, nextCopy);
       toast.success("Todas as sugestões aplicadas!");
     } catch (e) {
       toast.error("Falha ao corrigir tudo.");
     } finally {
       setIsApplying(null);
     }
   };
 
    return (
      <div className="space-y-4">
        <EditorialDNAPanel />
        
        <ObjectiveControlPanel
         objective={strategicObjective}
         intensity={intensity}
         injectHuman={injectHuman}
         copy={item.copy || ""}
         onObjectiveChange={setStrategicObjective}
         onIntensityChange={setIntensity}
         onInjectHumanChange={setInjectHuman}
          onApplyTemplate={async (entry: LibraryEntry) => {
            setStrategicObjective(entry.objective);
            setIntensity(entry.intensity);
            await updateCopy(item.id, entry.copy);
            toast.success("Template aplicado a partir da biblioteca.");
          }}
          onGenerateArt={async () => {
            if (!currentPrompt) return;
            setIsApplying("generating_art");
            try {
              await generateImage.mutateAsync({
                post_id: item.id,
                style_hint: currentPrompt
              });

               await logPostEvent('media_generated', {
                prompt: currentPrompt,
                objective: strategicObjective
              });

              toast.success("Arte premium gerada com sucesso!");
              if (fetchItems) await fetchItems();
            } catch (e) {
              toast.error("Erro ao gerar arte: " + (e as Error).message);
            } finally {
              setIsApplying(null);
            }
          }}
          isGeneratingArt={isApplying === "generating_art"}
          currentPrompt={currentPrompt}
           coherence={coherence}
           carouselScript={currentDraft?.carousel}
           onCarouselEdit={handleCarouselEdit}
           similarityScore={similarityScore}
         />

       {strategicObjective && (
         <button
           onClick={handleApplyObjective}
           disabled={!!isApplying}
           className="w-full rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 py-2 text-[11px] font-black uppercase tracking-widest text-slate-950 disabled:opacity-50 transition-all shadow-lg shadow-amber-500/20"
         >
           {isApplying === "objective"
             ? "Aplicando posicionamento..."
             : `▸ Reescrever: ${OBJECTIVES[strategicObjective].label} · ${intensity === 1 ? "Leve" : intensity === 2 ? "Médio" : "Agressivo"}`}
         </button>
       )}

       <CreativeAssetAssistant 
         post={post} 
         onRefresh={fetchItems} 
         onSchedule={handleSchedule}
       />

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
           <div className="flex w-full items-center justify-between">
             <span>{suggestions.length === 0 ? "Otimização Concluída" : `Sugestões de Ajuste (${suggestions.length})`}</span>
             {fixableSuggestions.length > 1 && (
                <div className="flex items-center gap-2">
                  <select 
                    value={objective || ''} 
                    onChange={(e) => setObjective(e.target.value as any || undefined)}
                    className="bg-slate-900 border border-amber-500/30 rounded text-[9px] px-1 py-0.5 text-amber-200 outline-none"
                  >
                    <option value="">Objetivo...</option>
                    <option value="authority">Autoridade</option>
                    <option value="sales">Venda</option>
                     <option value="social_proof">Prova Social</option>
                     <option value="polemic">Polêmica</option>
                     <option value="founder_native">Founder Native</option>
                  </select>
                  <button
                    onClick={handleFixAll}
                    disabled={!!isApplying}
                    className="flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 transition-all hover:bg-amber-500/40 disabled:opacity-50"
                  >
                    <Wand2 className="size-3" />
                    Corrigir Tudo
                  </button>
                </div>
             )}
           </div>
        </div>
        
        {suggestions.length === 0 ? (
          <p className="text-[11px] text-emerald-200/70">
            Copy e hashtags validadas pelo scorer de qualidade.
          </p>
        ) : (
          <ul className="space-y-2">
             {suggestions.map((s, i) => {
               const canFix = s.type && ["question", "cta", "hashtags", "structure", "hook"].includes(s.type);
               if (s.type === "cta" || s.type === "hashtags") {
                 return (
                   <AdaptiveSuggestionItem
                     key={i}
                     draftId={item.id}
                     type={s.type as "cta" | "hashtags"}
                     copy={item.copy || ""}
                     category={item.category || ""}
                     objective={objective}
                     postScore={item.score}
                     text={s.text}
                     icon={s.icon}
                     onApply={async (nextCopy) => {
                       try {
                         await updateCopy(item.id, nextCopy);
                         toast.success("Variação aplicada!");
                       } catch {
                         toast.error("Falha ao aplicar variação");
                       }
                     }}
                   />
                 );
               }
               return (
                 <li key={i} className="group flex items-start justify-between gap-2 rounded-lg bg-white/5 p-2 text-[11px] transition-colors hover:bg-white/10">
                   <div className="flex items-start gap-2">
                     {s.icon === "warn" && <AlertTriangle className="mt-0.5 size-3 text-red-400" />}
                     {s.icon === "tip" && <Sparkles className="mt-0.5 size-3 text-amber-400" />}
                     {s.icon === "media" && <ImageIcon className="mt-0.5 size-3 text-sky-400" />}
                     <span className="text-white/80">{s.text}</span>
                   </div>
                   
                   {canFix && (
                     <button
                       onClick={() => handleApplySuggestion(s.type!)}
                       disabled={!!isApplying}
                       className={cn(
                         "flex shrink-0 items-center gap-1 rounded bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-300 transition-all hover:bg-amber-500/40 disabled:opacity-50",
                         isApplying === s.type && "animate-pulse"
                       )}
                     >
                       <Wand2 className="size-3" />
                       {isApplying === s.type ? "Aplicando..." : "Corrigir"}
                     </button>
                   )}
                 </li>
               );
             })}
          </ul>
        )}
      </div>
    </div>
  );
}
