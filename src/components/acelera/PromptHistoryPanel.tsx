 import { useQuery } from "@tanstack/react-query";
 import { supabase } from "@/integrations/supabase/client";
 import { Clock, Fingerprint, History, Info } from "lucide-react";
 import { formatDistanceToNow } from "date-fns";
 import { ptBR } from "date-fns/locale";
 import { Shimmer } from "@/components/ui/shimmer";
 import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
 
 interface Props {
   batchId?: string;
   currentPromptHash?: string;
 }
 
 export function PromptHistoryPanel({ batchId, currentPromptHash }: Props) {
   const { data: versions, isLoading } = useQuery({
     queryKey: ["prompt-versions", batchId],
     queryFn: async () => {
       if (!batchId) return [];
       const { data, error } = await supabase
         .from("creative_prompt_versions")
         .select("*")
         .eq("batch_id", batchId)
         .order("created_at", { ascending: false });
       
       if (error) throw error;
       return data;
     },
     enabled: !!batchId,
   });
 
   if (isLoading) return <Shimmer className="h-24 w-full rounded-xl" />;
   if (!versions || versions.length === 0) return null;
 
   return (
     <div className="space-y-3 rounded-xl border border-white/5 bg-slate-950/40 p-4">
       <div className="flex items-center gap-2 border-b border-white/10 pb-2">
         <History className="size-3.5 text-amber-400" />
         <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
           Histórico de Versões do Lote
         </h3>
       </div>
 
       <div className="space-y-2">
         {versions.map((v) => (
           <div 
             key={v.id} 
             className={`flex items-center justify-between rounded-lg border p-2 transition-all ${
               v.prompt_hash === currentPromptHash 
                 ? "border-amber-500/30 bg-amber-500/5 ring-1 ring-amber-500/20" 
                 : "border-white/5 bg-white/5 opacity-60 hover:opacity-100"
             }`}
           >
             <div className="flex flex-col gap-0.5">
               <div className="flex items-center gap-2">
                 <span className="text-[11px] font-bold text-white/90">{v.version_label}</span>
                 <div className="flex items-center gap-1 rounded bg-slate-950 px-1.5 py-0.5 text-[9px] font-mono text-amber-400/70 border border-amber-500/10">
                   <Fingerprint className="size-2.5" />
                   {v.prompt_hash}
                 </div>
                 {v.prompt_hash === currentPromptHash && (
                   <span className="text-[9px] font-bold text-amber-400/50 uppercase tracking-tighter">Ativo</span>
                 )}
               </div>
               <div className="flex items-center gap-1 text-[10px] text-white/30">
                 <Clock className="size-2.5" />
                 {v.created_at && formatDistanceToNow(new Date(v.created_at), { addSuffix: true, locale: ptBR })}
               </div>
             </div>
 
             <TooltipProvider>
               <Tooltip>
                 <TooltipTrigger asChild>
                   <div className="cursor-help rounded-full p-1 text-white/20 hover:bg-white/5 hover:text-white/40">
                     <Info className="size-3.5" />
                   </div>
                 </TooltipTrigger>
                 <TooltipContent side="left" className="max-w-[300px] border-amber-500/20 bg-slate-950 p-3">
                    <p className="font-mono text-[10px] text-amber-200/70">
                      {v.prompt_text.slice(0, 150)}...
                    </p>
                 </TooltipContent>
               </Tooltip>
             </TooltipProvider>
           </div>
         ))}
       </div>
     </div>
   );
 }