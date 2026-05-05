 import React, { useState, useEffect } from "react";
 import { Card } from "@/components/ui/card";
 import { Progress } from "@/components/ui/progress";
 import { Button } from "@/components/ui/button";
 import { Dna, RefreshCw, Zap, Award } from "lucide-react";
 import { dnaEngine } from "@/lib/dna-engine";
 import { loadLibrary, EditorialDNA, DEFAULT_DNA } from "@/lib/objective-engine";
 import { useToast } from "@/components/ui/use-toast";
 import { useAuth } from "@/lib/auth";
 import { Badge } from "@/components/ui/badge";
 
 export const EditorialDNAPanel = () => {
   const { user } = useAuth();
   const { toast } = useToast();
   const [dna, setDna] = useState<EditorialDNA>(DEFAULT_DNA);
   const [loading, setLoading] = useState(false);
 
   const fetchDNA = async () => {
     if (!user) return;
     try {
       const data = await dnaEngine.getDNA(user.id);
       setDna(data);
     } catch (err) {
       console.error("Erro ao buscar DNA:", err);
     }
   };
 
   useEffect(() => {
     fetchDNA();
   }, [user]);
 
   const handleSync = async () => {
     if (!user) return;
     setLoading(true);
     try {
       const library = loadLibrary();
       if (library.length === 0) {
         toast({
           title: "Biblioteca Vazia",
           description: "Salve alguns posts de alta performance para treinar seu DNA.",
           variant: "destructive",
         });
         return;
       }
 
       const updated = await dnaEngine.learnFromPerformance(user.id, library);
       setDna(updated);
       toast({
         title: "DNA Evoluído!",
         description: "Acelera IA aprendeu novos padrões do seu estilo editorial.",
       });
     } catch (err) {
       toast({
         title: "Erro na Sincronização",
         description: "Não foi possível atualizar o DNA no momento.",
         variant: "destructive",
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