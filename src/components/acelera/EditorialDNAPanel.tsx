 import React, { useState, useEffect } from "react";
 import { Card } from "@/components/ui/card";
 import { Progress } from "@/components/ui/progress";
 import { Button } from "@/components/ui/button";
 import { Dna, RefreshCw, Zap, Award } from "lucide-react";
 import { dnaEngine, DNALogEntry } from "@/lib/dna-engine";
 import { loadLibrary, EditorialDNA, DEFAULT_DNA, OBJECTIVES } from "@/lib/objective-engine";
 import { ScrollArea } from "@/components/ui/scroll-area";
 import { History, ArrowUpRight, TrendingDown } from "lucide-react";
 import { toast } from "sonner";
 import { useAuth } from "@/lib/auth";
 import { Badge } from "@/components/ui/badge";
 
 export const EditorialDNAPanel = () => {
   const { user } = useAuth();
   const [dna, setDna] = useState<EditorialDNA>(DEFAULT_DNA);
   const [logs, setLogs] = useState<DNALogEntry[]>([]);
   const [loading, setLoading] = useState(false);
   const [showLogs, setShowLogs] = useState(false);
 
   const fetchData = async () => {
     if (!user) return;
     try {
       const [dnaData, logsData] = await Promise.all([
         dnaEngine.getDNA(user.id),
         dnaEngine.getEvolutionLogs(user.id)
       ]);
       setDna(dnaData);
       setLogs(logsData);
     } catch (err) {
       console.error("Erro ao buscar dados do DNA:", err);
     }
   };
 
   useEffect(() => {
     fetchData();
   }, [user]);
         <Button
           variant="ghost"
           size="sm"
           onClick={() => setShowLogs(!showLogs)}
           className="text-zinc-400 hover:text-white ml-auto mr-2"
         >
           <History className="w-4 h-4" />
         </Button>
 
         {showLogs && logs.length > 0 && (
           <div className="mt-4 pt-4 border-t border-zinc-800">
             <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-2">
               <History className="w-3 h-3" />
               Log de Evolução Editorial
             </h4>
             <ScrollArea className="h-[200px] pr-4">
               <div className="space-y-4">
                 {logs.map((log) => (
                   <div key={log.id} className="p-3 rounded-lg bg-zinc-950/50 border border-zinc-800 space-y-2">
                     <div className="flex justify-between items-start">
                       <span className="text-[10px] text-zinc-500">
                         {new Date(log.created_at).toLocaleDateString()} {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                       </span>
                       <Badge variant="outline" className="text-[9px] border-emerald-500/20 text-emerald-400 bg-emerald-500/5">
                         Reforçado
                       </Badge>
                     </div>
                     <p className="text-[11px] text-zinc-300 font-medium">{log.changes.delta}</p>
                     <ul className="space-y-1">
                       {log.changes.reinforced.map((r, i) => (
                         <li key={i} className="text-[10px] text-zinc-400 flex items-center gap-1.5">
                           <ArrowUpRight className="w-2.5 h-2.5 text-emerald-500" />
                           {r}
                         </li>
                       ))}
                       {log.changes.penalized.map((p, i) => (
                         <li key={i} className="text-[10px] text-zinc-400 flex items-center gap-1.5">
                           <TrendingDown className="w-2.5 h-2.5 text-rose-500" />
                           {p}
                         </li>
                       ))}
                     </ul>
                   </div>
                 ))}
               </div>
             </ScrollArea>
           </div>
         )}
 
   const handleSync = async () => {
     if (!user) return;
     setLoading(true);
     try {
       const library = loadLibrary();
       if (library.length === 0) {
         toast.error("Biblioteca Vazia", {
           description: "Salve alguns posts de alta performance para treinar seu DNA.",
         });
         return;
       }
 
       const updated = await dnaEngine.learnFromPerformance(user.id, library);
       setDna(updated);
       toast.success("DNA Evoluído!", {
         description: "Acelera IA aprendeu novos padrões do seu estilo editorial.",
       });
     } catch (err) {
       toast.error("Erro na Sincronização", {
         description: "Não foi possível atualizar o DNA no momento.",
       });
     } finally {
       setLoading(false);
     }
   };
 
   return (
     <Card className="p-4 bg-zinc-900/50 border-zinc-800 backdrop-blur-sm">
       <div className="flex items-center justify-between mb-4">
         <div className="flex items-center gap-2">
           <div className="p-2 rounded-full bg-emerald-500/10 text-emerald-500">
             <Dna className="w-5 h-5" />
           </div>
           <div>
             <h3 className="text-sm font-semibold text-zinc-100">DNA Editorial</h3>
             <p className="text-xs text-zinc-500">Consistência Evolutiva</p>
           </div>
         </div>
         <Button
           variant="ghost"
           size="sm"
           onClick={handleSync}
           disabled={loading}
           className="text-zinc-400 hover:text-white"
         >
           <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
           Sincronizar
         </Button>
       </div>
 
       <div className="space-y-4">
         <div className="space-y-1">
           <div className="flex justify-between text-xs mb-1">
             <span className="text-zinc-400">Score de Evolução</span>
             <span className="text-emerald-400 font-bold">{dna.evolution_score}%</span>
           </div>
           <Progress value={dna.evolution_score} className="h-1.5 bg-zinc-800" />
         </div>
 
         <div className="grid grid-cols-2 gap-3">
           <div className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
             <div className="flex items-center gap-2 mb-1">
               <Zap className="w-3 h-3 text-amber-400" />
               <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">Objetivo Foco</span>
             </div>
             <p className="text-xs font-semibold text-zinc-200 capitalize">
               {dna.dominant_objective || "Nenhum"}
             </p>
           </div>
           <div className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
             <div className="flex items-center gap-2 mb-1">
               <Award className="w-3 h-3 text-emerald-400" />
               <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">Intensidade Média</span>
             </div>
             <p className="text-xs font-semibold text-zinc-200">
               {dna.avg_intensity.toFixed(1)} / 3.0
             </p>
           </div>
         </div>
 
         {dna.style_keywords.length > 0 && (
           <div className="flex flex-wrap gap-1.5">
             {dna.style_keywords.slice(0, 5).map((kw, i) => (
               <Badge key={i} variant="secondary" className="bg-zinc-800 text-[10px] border-zinc-700 text-zinc-400 py-0 px-2">
                 {kw}
               </Badge>
             ))}
           </div>
         )}
       </div>
     </Card>
   );
 };