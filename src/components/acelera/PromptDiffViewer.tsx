 import { useMemo } from "react";
 import * as diff from "diff";
 import { cn } from "@/lib/utils";
 import { ArrowRight, Fingerprint } from "lucide-react";
 
 interface Props {
   oldText: string;
   newText: string;
   oldLabel?: string;
   newLabel?: string;
   className?: string;
 }
 
 export function PromptDiffViewer({ oldText, newText, oldLabel = "Preview", newLabel = "Final (Backend)", className }: Props) {
   const diffs = useMemo(() => {
     return diff.diffLines(oldText || "", newText || "");
   }, [oldText, newText]);
 
   const hasChanges = diffs.some(d => d.added || d.removed);
 
   return (
     <div className={cn("flex flex-col gap-3 rounded-xl border border-white/5 bg-slate-950/40 p-4", className)}>
       <div className="flex items-center justify-between border-b border-white/10 pb-2">
         <div className="flex items-center gap-2">
           <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">{oldLabel}</span>
           <ArrowRight className="size-3 text-white/20" />
           <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">{newLabel}</span>
         </div>
         {!hasChanges && (
           <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
             PROMPT ÍNTEGRO (100% IDENTICIDADE)
           </span>
         )}
       </div>
 
       <div className="max-h-[300px] overflow-y-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed">
         {diffs.map((part, index) => {
           const color = part.added 
             ? "text-emerald-400 bg-emerald-500/10" 
             : part.removed 
               ? "text-red-400 bg-red-500/10 line-through decoration-red-500/50" 
               : "text-white/60";
           
           return (
             <span key={index} className={cn("inline whitespace-pre-wrap px-0.5", color)}>
               {part.value}
             </span>
           );
         })}
       </div>
 
       <div className="flex items-center gap-4 text-[10px] text-white/30">
         <div className="flex items-center gap-1">
           <div className="size-2 rounded-full bg-red-500/40" />
           <span>Removido pelo Sanitizer</span>
         </div>
         <div className="flex items-center gap-1">
           <div className="size-2 rounded-full bg-emerald-500/40" />
           <span>Injetado pelo Backend</span>
         </div>
       </div>
     </div>
   );
 }