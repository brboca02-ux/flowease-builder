import { motion, AnimatePresence } from "framer-motion";
    import { X, Download, ExternalLink, Info, AlertTriangle, Cpu, FileText, Camera, Fingerprint, CheckCircle2, Upload, Copy, Wand2, History, Loader2, RefreshCw } from "lucide-react";
  import { cn } from "@/lib/utils";
import type { BatchSlotEvent } from "@/lib/acelera-api";
import { toast } from "sonner";
 import { DeterministicRenderer } from "./DeterministicRenderer";
 import { PromptDiffViewer } from "./PromptDiffViewer";
 import { PromptHistoryPanel } from "./PromptHistoryPanel";
 import { supabase } from "@/integrations/supabase/client";
import { toPng } from "html-to-image";
 import { useRef, useMemo, useState, ChangeEvent } from "react";
import CryptoJS from "crypto-js";

interface Props {
   slot: BatchSlotEvent | null;
   prompt: string;
   onClose: () => void;
    initialTab?: "visual" | "audit" | "history";
    onRetry?: () => void;
    isGenerating?: boolean;
}

   /**
    * Normaliza URLs de imagem de diversos campos possíveis.
    */
   function resolveImageUrl(slot: BatchSlotEvent): string | undefined {
     const val = slot.imageUrl || 
                 (slot as any).image_url || 
                 (slot as any).media_url || 
                 (slot as any).mediaUrl || 
                 slot.resultContent?.imageUrl || 
                 slot.resultContent?.image_url || 
                 slot.resultContent?.media_url;
     
     if (!val) return undefined;
     return val;
   }
 
   /**
    * Infere se o conteúdo é uma imagem pela URL.
    */
   function isImageUrl(url: string | undefined): boolean {
     if (!url) return false;
     const cleanUrl = url.split('?')[0].toLowerCase();
     return cleanUrl.endsWith('.png') || 
            cleanUrl.endsWith('.jpg') || 
            cleanUrl.endsWith('.jpeg') || 
            cleanUrl.endsWith('.webp') || 
            cleanUrl.endsWith('.gif') || 
            url.includes('acelera-creatives');
   }
 
   export function CreativePreviewModal({ slot, prompt, onClose, initialTab = "visual", onRetry, isGenerating }: Props) {
     const previewRef = useRef<HTMLDivElement>(null);
      const [activeTab, setActiveTab] = useState<"visual" | "audit" | "history">(initialTab || "visual");
     
     const imageUrl = slot ? resolveImageUrl(slot) : undefined;
     const hasImage = isImageUrl(imageUrl);
 
     // Sincronizar activeTab quando o initialTab muda (ao abrir modal de slots diferentes)
     useMemo(() => {
       if (initialTab) setActiveTab(initialTab);
     }, [initialTab, slot?.index]);
   
    const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
 
   const promptHash = useMemo(() => {
     if (!prompt) return null;
     return CryptoJS.SHA256(prompt).toString().substring(0, 12).toUpperCase();
   }, [prompt]);
 
   const originalPrompt = (slot as any)?.layoutSpec?.original_prompt || (slot as any)?.originalPrompt || prompt;
   const finalSentPrompt = (slot as any)?.layoutSpec?.final_sent_prompt || (slot as any)?.finalSentPrompt || prompt;
   const structuralCheck = (slot?.resultContent as any)?.structural_check || "unknown";
  const open = slot !== null;
  const isDone = slot?.status === "done" || (slot?.status as string) === "completed";
   const isError = slot?.status === "error" || (slot?.status as string) === "failed" || slot?.errorCode === "NO_CREDITS" || slot?.errorCode === "RATE_LIMIT" || (!!slot?.error && slot.status !== "processing");

  async function download() {
    if (!slot) return;
    
    try {
      if (slot.resultContent?.type === "deterministic" && previewRef.current) {
        const dataUrl = await toPng(previewRef.current, { quality: 0.95 });
        const link = document.createElement('a');
        link.download = `acelera-criativo-${String((slot.index || 0) + 1).padStart(3, "0")}.png`;
        link.href = dataUrl;
        link.click();
      } else if (slot.imageUrl) {
        const r = await fetch(slot.imageUrl);
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `acelera-criativo-${String((slot.index || 0) + 1).padStart(3, "0")}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error(err);
      toast.error("Falha ao baixar imagem");
    }
  }

  async function copyExternalPrompt() {
    if (!prompt) return;
    try {
      const externalPrompt = `Create a professional social media creative: ${prompt}\n\nVariation: ${slot?.variation || 'Default'}\n\nTechnical specs: 4:5 aspect ratio, high resolution, photorealistic or high-quality graphic design.`;
      await navigator.clipboard.writeText(externalPrompt);
      toast.success("Prompt para ferramenta externa copiado!");
    } catch (err) {
      toast.error("Erro ao copiar prompt");
    }
  }

  async function handleManualUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !slot?.jobId) return;

    setIsUploading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) throw new Error("Usuário não autenticado");

      const fileExt = file.name.split('.').pop();
      const fileName = `${slot.jobId}_manual_${Date.now()}.${fileExt}`;
      const filePath = `${session.user.id}/manual_uploads/${fileName}`;

      // 1. Upload to Storage
      const { error: uploadError } = await supabase.storage
        .from('acelera-creatives')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('acelera-creatives')
        .getPublicUrl(filePath);

      // 2. Update Job
      const { error: updateError } = await supabase
        .from('creative_jobs')
        .update({ 
          image_url: publicUrl,
          status: 'completed',
          error_message: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', slot.jobId);

      if (updateError) throw updateError;

      toast.success("Imagem enviada e vinculada com sucesso!");
    } catch (err: any) {
      console.error("Upload manual error:", err);
      toast.error(err.message || "Erro ao fazer upload");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <AnimatePresence>
      {open && slot && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="relative grid max-h-[88vh] w-full max-w-5xl gap-0 overflow-hidden rounded-2xl border border-amber-500/30 bg-slate-950 shadow-[0_0_60px_-10px_rgba(212,175,55,0.4)] md:grid-cols-[minmax(0,1fr)_320px]"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
             <div className="flex flex-col overflow-hidden bg-slate-950">
               <div className="flex border-b border-white/10 bg-black/20 p-1">
                 <button 
                   onClick={() => setActiveTab("visual")}
                   className={`flex-1 rounded-md py-2 text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'visual' ? 'bg-amber-500 text-slate-950 shadow-lg' : 'text-white/40 hover:text-white/60'}`}
                 >
                   <div className="flex items-center justify-center gap-2">
                     <Camera className="size-3" /> Visual
                   </div>
                 </button>
                  <button 
                    onClick={() => setActiveTab("audit")}
                    className={`flex-1 rounded-md py-2 text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'audit' ? 'bg-amber-500 text-slate-950 shadow-lg' : 'text-white/40 hover:text-white/60'}`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <Fingerprint className="size-3" /> Audit
                    </div>
                  </button>
                  <button 
                    onClick={() => setActiveTab("history")}
                    className={`flex-1 rounded-md py-2 text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'history' ? 'bg-amber-500 text-slate-950 shadow-lg' : 'text-white/40 hover:text-white/60'}`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <History className="size-3" /> Histórico
                    </div>
                  </button>
               </div>
 
                <div ref={previewRef} className="relative flex-1 grid place-items-center p-0 overflow-hidden min-h-[400px]">
                  {activeTab === "visual" ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4">
                      {/* Prioridade: Mostrar Imagem ou Deterministic */}
                        {slot.imageUrl ? (
                         <div className="relative group">
                           <img
                             src={slot.imageUrl}
                             alt={`Criativo ${slot.index + 1}`}
                             className={cn(
                               "max-h-[80vh] w-auto rounded-lg object-contain transition-all duration-500",
                               (slot.status === "processing" || isError) ? "opacity-40 blur-[2px]" : "opacity-100 blur-0"
                             )}
                             onLoad={() => {
                               if (import.meta.env.DEV) console.log("[preview-modal] Imagem carregada com sucesso.");
                             }}
                             onError={(e) => {
                               console.error("[creative-preview-error] Erro ao carregar imagem:", slot.imageUrl);
                               const img = e.currentTarget;
                               img.style.display = 'none';
                               const parent = img.parentElement;
                               if (parent) {
                                 const errorDiv = document.createElement('div');
                                 errorDiv.className = "flex flex-col items-center justify-center bg-slate-900/80 text-red-400 p-8 text-center rounded-xl border border-red-500/20";
                                 errorDiv.innerHTML = `
                                   <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mb-4 text-red-500"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                                   <h4 class="text-sm font-black uppercase tracking-widest mb-2">Imagem não carregada</h4>
                                   <p class="text-xs text-white/40 max-w-xs">A imagem foi gerada, mas não foi possível carregar o preview no momento. Tente recarregar a página.</p>
                                   <button class="mt-4 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-[10px] font-bold uppercase transition-all" onclick="window.location.reload()">Recarregar Página</button>
                                 `;
                                 parent.appendChild(errorDiv);
                               }
                             }}
                           />
                         </div>
                          ) : (slot.resultContent?.type === "deterministic" || (slot.resultContent && (slot.resultContent.headline || slot.resultContent.content || (slot as any).result_content)) || (slot as any).result_content) ? (
                         <div className={cn(
                           "w-full h-full max-h-[80vh] overflow-hidden flex items-center justify-center",
                           (slot.resultContent as any)?.template_slug?.includes("whatsapp") ? "p-8" : ""
                         )}>
                           <DeterministicRenderer 
                              data={slot.resultContent || (slot as any).result_content} 
                             className={cn(
                               "w-full h-auto object-contain",
                               (slot.resultContent as any)?.template_slug?.includes("whatsapp") ? "max-w-[400px]" : "max-w-[600px] aspect-square"
                             )}
                           />
                         </div>
                      ) : !isError && slot.status !== "processing" ? (
                        <div className="flex flex-col items-center gap-4 text-white/20">
                          <FileText className="size-16" />
                          <p className="font-bold uppercase tracking-wider">Conteúdo Gerado (Texto)</p>
                        </div>
                      ) : null}
 
                      {/* Overlay: Erro */}
                      {isError && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[1px] p-6 text-center animate-in fade-in duration-300">
                          <div className="rounded-full bg-red-500/10 p-4 border border-red-500/20 mb-4">
                            <AlertTriangle className="size-12 text-red-400" />
                          </div>
                          <h4 className="text-lg font-bold uppercase tracking-wider text-red-200">Falha na Geração</h4>
                          <p className="mt-2 text-sm text-red-100/70 max-w-xs mx-auto">
                            {slot?.errorCode === "NO_CREDITS" 
                              ? "Créditos da IA esgotados. Adicione créditos no workspace da Lovable para continuar."
                              : slot?.errorCode === "RATE_LIMIT"
                                ? "Muitas tentativas em sequência. Aguarde alguns segundos e tente novamente."
                                 : slot.error || "Erro inesperado."}
                           </p>
                           {onRetry && (
                             <button
                               onClick={(e) => {
                                 e.stopPropagation();
                                 onRetry();
                               }}
                               className="mt-4 flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-600"
                             >
                               <RefreshCw className="size-3.5" /> Tentar Novamente
                             </button>
                           )}
                         </div>
                       )}
 
                      {/* Overlay: Loading */}
                      {slot.status === "processing" && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/20 backdrop-blur-[1px] animate-in fade-in duration-300">
                          <div className="relative mb-6">
                            <div className="size-24 rounded-full border-2 border-amber-500/20 border-t-amber-500 animate-spin" />
                            <Cpu className="absolute inset-0 m-auto size-10 text-amber-500/40 animate-pulse" />
                          </div>
                          <h4 className="text-sm font-black uppercase tracking-widest text-amber-200">Processando Versão</h4>
                        </div>
                      )}
                    </div>
                  ) : activeTab === "audit" ? (
                     <div className="w-full h-full overflow-y-auto p-6 space-y-6 bg-slate-950/50">
                      <div className="grid grid-cols-2 gap-4">
                        <div className={`rounded-xl border p-4 ${structuralCheck === 'passed' ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-red-500/30 bg-red-500/5'}`}>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-white/40 mb-1">Check Estrutural</p>
                          <div className="flex items-center gap-2">
                            {structuralCheck === 'passed' ? (
                              <CheckCircle2 className="size-4 text-emerald-400" />
                            ) : (
                              <AlertTriangle className="size-4 text-red-400" />
                            )}
                             <div className="flex flex-col">
                               <span className={`text-xs font-bold ${structuralCheck === 'passed' ? 'text-emerald-400' : 'text-red-400'}`}>
                                 {structuralCheck === 'passed' ? 'CONFORMIDADE TOTAL' : 'DIVERGÊNCIA ESTRUTURAL'}
                               </span>
                               <span className="text-[9px] text-white/30">
                                 {structuralCheck === 'passed' 
                                   ? 'Headline, Quote e Body validados.' 
                                   : `Campos ausentes: ${structuralCheck.replace('missing_', '').replace(/_/g, ', ')}`}
                               </span>
                             </div>
                          </div>
                        </div>
                        <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-white/40 mb-1">Integridade Hash</p>
                          <div className="flex items-center gap-2 text-blue-400">
                            <Fingerprint className="size-4" />
                            <span className="text-xs font-bold">{slot?.promptHash || promptHash}</span>
                          </div>
                        </div>
                      </div>
  
                      <PromptDiffViewer 
                        oldText={originalPrompt} 
                        newText={finalSentPrompt} 
                        oldLabel="Input do Preview"
                        newLabel="Enviado para a IA"
                      />
  
                      {slot?.batchId && (
                         <PromptHistoryPanel 
                           batchId={slot.batchId} 
                           currentPromptHash={slot.promptHash || promptHash || undefined} 
                         />
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-full overflow-y-auto p-6 space-y-6 bg-slate-950/50">
                       <div className="flex items-center gap-3 mb-2">
                          <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
                             <History className="size-5 text-amber-500" />
                          </div>
                          <div>
                             <h3 className="text-sm font-bold text-white uppercase tracking-widest">Histórico de Versões</h3>
                             <p className="text-[10px] text-white/40 uppercase tracking-tighter">Compare e restaure gerações anteriores</p>
                          </div>
                       </div>
                       
                       {slot?.batchId && (
                         <PromptHistoryPanel 
                           batchId={slot.batchId} 
                           currentPromptHash={slot.promptHash || promptHash || undefined} 
                         />
                       )}
                       
                       <div className="rounded-xl border border-white/5 bg-slate-900/40 p-4">
                          <p className="text-[10px] font-bold text-white/40 uppercase mb-3 tracking-widest flex items-center gap-2">
                             <Info className="size-3" /> Sobre o Histórico
                          </p>
                          <p className="text-xs text-white/60 leading-relaxed">
                             Cada vez que você clica em <strong>"Gerar nova versão"</strong>, uma nova entrada é criada no histórico do lote. 
                             Você pode visualizar as variações de prompt que levaram a este resultado específico e auditar a evolução da estratégia.
                          </p>
                       </div>
                    </div>
                  )}
               </div>
             </div>
             <div className="flex flex-col border-l border-white/10 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Criativo #{String(slot.index + 1).padStart(2, "0")}
                  </p>
                  {slot.variation && (
                    <p className="mt-1 text-xs text-white/70">
                      Variação: <span className="font-medium text-emerald-300">{slot.variation}</span>
                    </p>
                  )}
                </div>
                <button onClick={onClose} className="rounded-md p-1 text-white/50 hover:bg-white/10 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>

              {/* Status Debug Info Panel */}
              <div className="mb-4 space-y-2">
                 <div className="flex items-center justify-between rounded-lg bg-black/40 border border-white/5 p-2 text-[10px] font-bold uppercase">
                    <span className="text-white/40">Status:</span>
                    <span className={isDone ? "text-emerald-400" : isError ? "text-red-400" : "text-amber-400"}>
                       {slot.status}
                    </span>
                 </div>
                 <div className="flex items-center justify-between rounded-lg bg-black/40 border border-white/5 p-2 text-[10px] font-bold uppercase">
                    <span className="text-white/40 text-[9px]">Provedor:</span>
                    <span className="text-amber-200">{slot.provider || "pendente"}</span>
                 </div>
                 <div className="flex items-center justify-between rounded-lg bg-black/40 border border-white/5 p-2 text-[10px] font-bold uppercase">
                    <span className="text-white/40">Tentativas:</span>
                    <span className="text-white">{slot.attempts || 0} / 3</span>
                 </div>
              </div>

               {(isDone || isError) && (
                 <div className="mb-4 flex flex-col gap-2">
                   {onRetry && (
                     <button
                       disabled={isGenerating || slot?.status === "processing"}
                       onClick={(e) => {
                         e.stopPropagation();
                         onRetry();
                       }}
                       className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-400 to-amber-600 py-2.5 text-xs font-black uppercase tracking-widest text-slate-950 shadow-lg transition-all hover:brightness-110 active:scale-95 disabled:opacity-50"
                     >
                       {slot?.status === "processing" ? (
                         <><Loader2 className="size-3.5 animate-spin" /> Gerando...</>
                       ) : (
                         <><RefreshCw className="size-3.5" /> Gerar nova versão</>
                       )}
                     </button>
                   )}
                   
                   <div className="flex gap-2">
                  <button
                    onClick={download}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                  >
                    <Download className="size-3.5" /> Baixar
                  </button>
                  {slot.imageUrl && (
                    <a
                      href={slot.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-white/80 transition hover:bg-white/10"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                   )}
                   </div>
                 </div>
              )}

               <div className="mt-auto flex flex-col gap-3 pt-4 border-t border-white/5">
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/40">Prompt & Security</p>
                    {(slot as any).promptHash && (
                       <div className="flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 border border-emerald-500/20">
                         <Fingerprint className="size-2.5 text-emerald-400" />
                         <span className="font-mono text-[9px] text-emerald-400 font-bold uppercase">{(slot as any).promptHash}</span>
                       </div>
                    )}
                  </div>

                  <div className="flex-1 flex flex-col min-h-0">
                    <pre className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-slate-950 p-3 font-mono text-[10px] leading-relaxed text-white/50 max-h-[140px]">
                      {prompt || "—"}
                    </pre>
                    {prompt && (
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(prompt);
                            toast.success("Prompt otimizado copiado!");
                          } catch (err) {
                            toast.error("Erro ao copiar prompt");
                          }
                        }}
                        className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-white/5 py-2 text-[10px] font-bold uppercase tracking-wider text-white/60 transition hover:bg-white/10 hover:text-white border border-white/10"
                      >
                        <Copy className="size-3" /> Copiar Prompt Otimizado
                      </button>
                    )}
                  </div>
               </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
