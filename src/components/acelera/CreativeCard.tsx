import { motion } from "framer-motion";
 import { CheckCircle2, Loader2, AlertCircle, Clock, Search, RefreshCw, Cpu, Sparkles, FileText, Wand2, History, ImageIcon } from "lucide-react";
import type { BatchSlotEvent } from "@/lib/acelera-api";
 import { DeterministicRenderer } from "./DeterministicRenderer";
 import { useState, useEffect } from "react";

interface Props {
  slot: BatchSlotEvent;
  onPreview: (tab?: "visual" | "audit" | "history") => void;
  onRetry?: () => void;
  /** Se true, imagem é carregada com prioridade. */
  priority?: boolean;
  /** Callback para pré-visualizar imagem parcial (em processamento) */
  onPreviewPartial?: () => void;
}

/**
 * Normaliza URLs de imagem de diversos campos possíveis.
 */
export function resolveImageUrl(item: any): string | null {
  if (!item) return null;
  return (
    item.imageUrl || 
    item.image_url || 
    item.media_url || 
    item.mediaUrl || 
    item.resultContent?.imageUrl || 
    item.resultContent?.image_url || 
    item.resultContent?.media_url ||
    item.result?.imageUrl ||
    item.result?.image_url ||
    item.result?.media_url ||
    null
  );
}

/**
 * Infere se o conteúdo é uma imagem pela URL.
 */
export function isImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const cleanUrl = url.split('?')[0].toLowerCase();
  return (
    /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(cleanUrl) || 
    url.includes('acelera-creatives')
  );
}

   export function CreativeCard({ slot, onPreview, onRetry, priority = false, onPreviewPartial }: Props) {
     const status = slot.status;
     const [imageLoaded, setImageLoaded] = useState(false);
     const [imageError, setImageError] = useState(false);
 
      const imageUrl = resolveImageUrl(slot) || undefined;
      const hasImage = isImageUrl(imageUrl || undefined);
 
     // Reset image states when URL changes
     useEffect(() => {
       setImageLoaded(false);
       setImageError(false);
     }, [imageUrl]);
 
     const isProcessing = status === "processing" || (status as string) === "pending" || (status as string) === "queued";
     const isCompleted = status === "done" || (status as string) === "completed";
      // Só mostrar PRONTO se o job estiver concluído, a imagem carregada com sucesso e sem erro
      const isActuallyReady = isCompleted && hasImage && imageLoaded && !imageError;
 
     // Debug log detalhado para render final
     useEffect(() => {
       if (import.meta.env.DEV && (isCompleted || isProcessing)) {
         console.log("[final-render-debug]", {
           jobId: slot.jobId,
           status,
           provider: slot.provider,
           imageUrl,
           image_url: (slot as any).image_url,
           media_url: (slot as any).media_url,
           hasImage,
           imageLoaded,
           imageError,
           type: slot.resultContent?.type,
           format: slot.resultContent?.format || slot.resultContent?.template_slug
         });
       }
     }, [isCompleted, isProcessing, slot.jobId, status, slot.provider, imageUrl, hasImage, imageLoaded, imageError, slot.resultContent]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 25 }}
      className={`group relative aspect-square overflow-hidden rounded-xl border bg-slate-950/80 ${
        (status === "done" || (status as string) === "completed")
          ? "border-emerald-400/40 shadow-[0_0_20px_-5px_rgba(16,185,129,0.4)]"
          : (status === "error" || (status as string) === "failed")
            ? "border-red-500/50"
            : (status === "processing")
              ? "border-amber-400/40 shadow-[0_0_20px_-5px_rgba(212,175,55,0.4)]"
              : "border-white/10"
      } cursor-pointer`}
       onClick={
         status === "processing" 
           ? onPreviewPartial 
           : (status === "done" || (status as string) === "completed" || status === "error" || (status as string) === "failed") 
               ? () => onPreview("visual") 
             : undefined
       }
    >
       {/* Imagem Placeholder Progressiva (usada enquanto processing se não houver anterior) */}
       {status === "processing" && !slot.imageUrl && (
        <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center p-4">
           <Sparkles className="size-8 text-amber-500/20 mb-2 animate-pulse" />
           <p className="text-[8px] font-bold text-white/30 text-center uppercase tracking-widest leading-tight">
             Compondo<br/>Arte Final
           </p>
        </div>
      )}

       {/* Conteúdo: Imagem Real (Prioridade) ou Determinístico */}
        {(isCompleted || isProcessing || status === "error" || (status as string) === "failed") && (
         <motion.div className="h-full w-full relative">
            {hasImage ? (
              imageError ? (
                <div className="h-full w-full flex flex-col items-center justify-center bg-slate-900/80 text-red-400 p-4 text-center">
                  <AlertCircle className="size-6 mb-2" />
                  <p className="text-[10px] font-bold uppercase tracking-tight">Falha no Preview</p>
                  <p className="text-[8px] text-white/40 mt-1">Imagem gerada, mas não foi possível carregar o preview. Tente novamente.</p>
                </div>
              ) : (
                <>
                  <motion.img
                    key={imageUrl}
                    initial={{ opacity: 0, filter: "blur(10px)" }}
                    animate={{ opacity: imageLoaded ? 1 : 0, filter: imageLoaded ? "blur(0px)" : "blur(10px)" }}
                    transition={{ duration: 0.6 }}
                    src={imageUrl}
                    alt={`Criativo ${slot.index + 1}`}
                    loading={priority ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-cover"
                    onLoad={() => {
                      console.log("[creative-card] Imagem carregada com sucesso:", imageUrl);
                      setImageLoaded(true);
                    }}
                    onError={() => {
                      console.error("[creative-card-error] Erro ao carregar imagem:", imageUrl);
                      setImageError(true);
                    }}
                  />
                  {!imageLoaded && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-amber-500/40">
                      <Loader2 className="size-6 animate-spin mb-2" />
                      <p className="text-[8px] font-bold uppercase tracking-widest">Carregando Preview...</p>
                    </div>
                  )}
                </>
              )
            ) : (slot.resultContent?.type === "deterministic" || (slot.resultContent && (slot.resultContent.headline || slot.resultContent.quote || slot.resultContent.body || slot.resultContent.content))) ? (
              <div className="h-full w-full bg-white scale-[0.5] origin-top overflow-hidden">
                <DeterministicRenderer 
                  data={slot.resultContent || (slot as any).result_content} 
                  className="h-full w-full"
                />
              </div>
            ) : isCompleted ? (
              <div className="h-full w-full flex flex-col items-center justify-center bg-slate-900/80 text-amber-400 p-4 text-center">
                <AlertCircle className="size-6 mb-2" />
                <p className="text-[10px] font-bold uppercase tracking-tight">Formato não suportado</p>
                <p className="text-[8px] text-white/40 mt-1">O conteúdo gerado não pôde ser renderizado automaticamente.</p>
              </div>
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center bg-slate-900 text-white/20 p-4">
                <FileText className="size-8 mb-2" />
                <p className="text-[10px] text-center font-bold uppercase">Conteúdo Gerado</p>
              </div>
            )}
          </motion.div>
        )}
             <>
               <motion.img
                 key={imageUrl}
                 initial={{ opacity: 0, filter: "blur(10px)" }}
                 animate={{ opacity: imageLoaded ? 1 : 0, filter: imageLoaded ? "blur(0px)" : "blur(10px)" }}
                 transition={{ duration: 0.6 }}
                 src={imageUrl}
                 alt={`Criativo ${slot.index + 1}`}
                 loading={priority ? "eager" : "lazy"}
                 decoding="async"
                 className="h-full w-full object-cover"
                 onLoad={() => setImageLoaded(true)}
                 onError={() => {
                   console.error("[creative-card-error] Erro ao carregar imagem:", imageUrl);
                   setImageError(true);
                 }}
               />
               {!imageLoaded && (
                 <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-amber-500/40">
                   <Loader2 className="size-6 animate-spin mb-2" />
                   <p className="text-[8px] font-bold uppercase tracking-widest">Carregando Preview...</p>
                 </div>
               )}
             </>
           ) : (imageError && hasImage) ? (
             <div className="h-full w-full flex flex-col items-center justify-center bg-slate-900/80 text-red-400 p-4 text-center">
               <AlertCircle className="size-6 mb-2" />
               <p className="text-[10px] font-bold uppercase tracking-tight">Falha no Preview</p>
               <p className="text-[8px] text-white/40 mt-1">Imagem gerada, mas não foi possível carregar o preview. Tente novamente.</p>
             </div>
           ) : (slot.resultContent?.type === "deterministic" || (slot.resultContent && (slot.resultContent.headline || slot.resultContent.quote || slot.resultContent.body || slot.resultContent.content))) ? (
             <div className="h-full w-full bg-white scale-[0.5] origin-top overflow-hidden">
               <DeterministicRenderer 
                 data={slot.resultContent || (slot as any).result_content} 
                 className="h-full w-full"
               />
             </div>
           ) : (
             <div className="h-full w-full flex flex-col items-center justify-center bg-slate-900 text-white/20 p-4">
               <FileText className="size-8 mb-2" />
               <p className="text-[10px] text-center font-bold uppercase">Conteúdo Gerado</p>
             </div>
           )}
         </motion.div>
       )}

      {/* Status Overlays */}
      {status === "processing" && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="acelera-shimmer absolute inset-0" />
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-2 text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] bg-slate-950/40 p-2 rounded-lg backdrop-blur-sm border border-amber-500/20">
              <Loader2 className="size-6 animate-spin" />
              <div className="flex flex-col items-center">
                <span className="font-mono text-[9px] font-bold uppercase tracking-widest">Acelerando</span>
                <span className="text-[7px] text-white/40 uppercase mt-0.5 animate-pulse">Compondo Arte Final...</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Queued */}
      {(status === "queued" || (status as string) === "pending") && (
        <div className="absolute inset-0 grid place-items-center text-white/30">
          <Clock className="size-7" />
        </div>
      )}

      {/* Error */}
      {(status === "error" || (status as string) === "failed") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
          {slot.error?.includes("ai_fallback_blocked") || slot.errorCode === "ai_fallback_blocked" ? (
            <>
              <div className="rounded-full bg-amber-500/20 p-2 border border-amber-500/30">
                <Sparkles className="size-6 text-amber-400" />
              </div>
              <div className="flex flex-col gap-1 px-1">
                <p className="text-[10px] font-bold text-amber-200 leading-tight uppercase tracking-tight">
                  IA Nativa Indisponível
                </p>
                <div className="bg-slate-950/60 rounded p-1.5 border border-amber-500/10">
                  <p className="text-[9px] text-amber-100/90 leading-tight italic line-clamp-3">
                    {slot.error || "Geração bloqueada por política de qualidade da IA Nativa."}
                  </p>
                </div>
                <div className="mt-1 flex flex-col gap-0.5">
                  <p className="text-[8px] font-bold text-white/50 uppercase tracking-wider">Como resolver:</p>
                  <p className="text-[8px] text-white/40 leading-tight">
                    Clique no botão abaixo para tentar gerar novamente. Se o erro persistir, tente simplificar o prompt ou aguarde alguns segundos.
                  </p>
                </div>
              </div>
              {onRetry && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRetry();
                  }}
                  className="mt-1 flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-amber-600 px-3 py-1.5 text-[10px] font-black text-slate-950 shadow-lg transition hover:brightness-110 active:scale-95"
                >
                  <Wand2 className="size-3" /> Gerar nova versão
                </button>
              )}
            </>
          ) : (
            <>
               <div className="relative group/error flex flex-col items-center">
                 <AlertCircle className="size-7 text-red-400 group-hover/error:scale-110 transition-transform" />
                 <div className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-slate-950 opacity-0 group-hover/error:opacity-100 transition-opacity">
                    <Wand2 className="size-2.5" />
                 </div>
               </div>
              <p className="line-clamp-3 text-[10px] text-red-200">{slot.error || "Erro na geração"}</p>
              {onRetry && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRetry();
                  }}
                  className="flex items-center gap-1 rounded-md border border-red-400/40 bg-red-500/10 px-2 py-1 text-[10px] font-bold text-red-200 hover:bg-red-500/20"
                >
                  <RefreshCw className="size-3" /> Tentar novamente
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Header Info: Slot number + Provider + Attempts */}
      <div className="absolute left-1.5 top-1.5 flex flex-col gap-1 z-10">
        <span className="w-fit rounded-md bg-slate-950/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white/70 backdrop-blur border border-white/5">
          #{String(slot.index + 1).padStart(2, "0")}
        </span>
        {(status === "processing" || status === "error" || (status as string) === "failed") && (
          <div className="flex flex-col gap-0.5">
            {slot.provider && (
              <span className="w-fit flex items-center gap-1 rounded bg-slate-950/90 px-1 py-0.5 text-[8px] font-bold text-amber-200/80 backdrop-blur border border-amber-500/20">
                <Cpu className="size-2" /> {slot.provider}
              </span>
            )}
            {slot.attempts !== undefined && slot.attempts > 0 && (
              <span className="w-fit rounded bg-slate-950/90 px-1 py-0.5 text-[8px] font-bold text-white/50 backdrop-blur border border-white/5">
                Tentativa {slot.attempts}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Variation badge */}
      {slot.variation && (
        <span className="absolute bottom-1.5 left-1.5 right-1.5 truncate rounded-md bg-slate-950/85 px-1.5 py-0.5 text-center font-mono text-[9px] text-white/70 backdrop-blur">
          {slot.variation}
        </span>
      )}

      {/* Done overlay - Agora só mostra "Validado" se a imagem carregou com sucesso */}
      {isCompleted && (
        <>
          {isActuallyReady ? (
            <span className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-bold text-emerald-950 shadow-lg">
              <CheckCircle2 className="size-3" /> Pronto
            </span>
          ) : !imageError && slot.imageUrl ? (
            <span className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-md bg-amber-500/90 px-1.5 py-0.5 text-[9px] font-bold text-amber-950 shadow-lg">
              <Loader2 className="size-3 animate-spin" /> Validando...
            </span>
          ) : (
            <span className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-md bg-red-500/90 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-lg">
              <AlertCircle className="size-3" /> Erro Visual
            </span>
          )}
          <div className="absolute inset-0 bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/60 group-hover:opacity-100 flex items-center justify-center">
             <div className="flex flex-col gap-2 p-4 w-full max-w-[160px]">
                <button
                  onClick={(e) => { e.stopPropagation(); onPreview("visual"); }}
                  className="flex items-center justify-center gap-2 rounded-lg bg-white/95 py-2 text-[10px] font-black uppercase tracking-widest text-slate-950 shadow-xl hover:bg-white transition-all active:scale-95"
                >
                  <Search className="size-3.5" /> Lupa
                </button>
                
                <button
                  onClick={(e) => { e.stopPropagation(); onPreview("history"); }}
                  className="flex items-center justify-center gap-2 rounded-lg bg-black/60 backdrop-blur-md border border-white/20 py-2 text-[10px] font-black uppercase tracking-widest text-white shadow-xl hover:bg-black/80 transition-all active:scale-95"
                >
                  <History className="size-3.5 text-amber-500" /> Histórico
                </button>
             </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-all translate-y-2 group-hover:translate-y-0">
             <button
               onClick={(e) => {
                 e.stopPropagation();
                 if (onRetry) onRetry();
               }}
               className="flex items-center justify-center gap-2 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-white hover:bg-black/80 hover:border-amber-500/50 transition-all shadow-2xl"
             >
               <RefreshCw className="size-3 text-amber-500" /> Nova Versão
             </button>
          </div>
        </>
      )}
    </motion.div>
  );
}
