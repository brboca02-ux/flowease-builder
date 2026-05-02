 import { useState } from "react";
 import { TrendingUp, Radio, Zap, ArrowRight, Brain, BarChart3, Globe, Users, Instagram, ExternalLink } from "lucide-react";
 import { Card } from "@/components/ui/card";
 import { Button } from "@/components/ui/button";
 import { Badge } from "@/components/ui/badge";
 import { useTrendingTermSignals, useViralNews, useTrendItems } from "@/lib/agenda-api";
 import { cn } from "@/lib/utils";
 import { toast } from "sonner";
 import { useNavigate } from "@tanstack/react-router";
 
 type InsightType = "educational" | "strategic" | "opportunity" | "authority";
 
 export default function Insights() {
   const navigate = useNavigate();
   const { data: rankedTrends, isLoading: loadingRanked } = useTrendingTermSignals();
   const { data: viralNews, isLoading: loadingViral } = useViralNews();
   const { data: trendItems, isLoading: loadingTrends } = useTrendItems();
 
   const [filterType, setFilterType] = useState<InsightType | "all">("all");
 
   const handleSendToDraft = (item: any) => {
     const title = item.termo || item.title || "Insight de Presença Digital";
     const context = item.contexto || item.summary || item.contentAngle || "";
     const source = item.origem || item.source || "TrendHub";
     
     navigate({
       to: "/agenda/acelera-ia",
       search: { tab: "setup" }
     });
     
     localStorage.setItem("infinda_pending_insight", JSON.stringify({
       title,
       context,
       source,
       type: filterType === "all" ? "strategic" : filterType
     }));
     
     toast.success("Insight enviado para o Motor de Conteúdo!");
   };
 
   return (
     <div className="mx-auto w-full max-w-7xl space-y-8 p-6">
       <header className="flex flex-col gap-2">
         <div className="flex items-center gap-2">
           <div className="rounded-xl bg-primary/10 p-2 text-primary">
             <Brain className="size-6" />
           </div>
           <h1 className="text-3xl font-bold tracking-tight">Centro de Insights</h1>
         </div>
         <p className="text-muted-foreground">Sinais estratégicos capturados para guiar sua produção de conteúdo.</p>
       </header>
 
       <div className="grid gap-8 lg:grid-cols-3">
         <section className="space-y-4">
           <div className="flex items-center gap-2">
             <BarChart3 className="size-5 text-indigo-500" />
             <h2 className="text-lg font-bold">Termos em Alta</h2>
           </div>
           <div className="space-y-3">
             {loadingRanked ? [1,2,3].map(i => <Card key={i} className="h-24 animate-pulse bg-muted/50" />) : 
               rankedTrends?.map((item, idx) => (
                 <Card key={idx} className="group relative overflow-hidden p-4 transition-all hover:border-primary/50">
                   <div className="flex flex-col gap-2">
                     <div className="flex items-center justify-between">
                       <Badge className={cn("text-[9px] font-black uppercase", item.prioridade === "urgente" ? "bg-rose-500" : "bg-slate-500")}>{item.score} pts</Badge>
                       <div className="flex gap-1">
                         {item.fontes.map(f => (
                           f === "trends" ? <Globe key={f} className="size-3 text-blue-500" /> :
                           f === "news" ? <TrendingUp key={f} className="size-3 text-emerald-500" /> :
                           <Users key={f} className="size-3 text-pink-500" />
                         ))}
                       </div>
                     </div>
                     <h3 className="text-sm font-bold leading-tight">{item.termo}</h3>
                     <Button size="sm" variant="ghost" className="mt-2 h-7 gap-1 px-2 text-[10px]" onClick={() => handleSendToDraft(item)}>
                       Gerar Rascunho <ArrowRight className="size-3" />
                     </Button>
                   </div>
                 </Card>
               ))
             }
           </div>
         </section>
 
         <section className="space-y-4">
           <div className="flex items-center gap-2">
             <Zap className="size-5 text-amber-500" />
             <h2 className="text-lg font-bold">Oportunidades Virais</h2>
           </div>
           <div className="space-y-4">
             {loadingViral ? [1,2].map(i => <Card key={i} className="h-40 animate-pulse bg-muted/50" />) : 
               viralNews?.map((item) => (
                 <Card key={item.id} className="flex flex-col border-amber-500/20 bg-gradient-to-br from-background to-amber-500/5 p-4 transition-all hover:border-amber-500/50">
                   <div className="mb-2 flex items-start justify-between gap-2">
                     <Badge className="bg-amber-500 text-[10px] font-black uppercase tracking-wider">Score {item.viralScore}</Badge>
                     <span className="text-[10px] text-muted-foreground">{item.source}</span>
                   </div>
                   <h3 className="line-clamp-2 text-sm font-bold leading-snug">{item.title}</h3>
                   <div className="mt-4 flex gap-2">
                     <Button size="sm" className="h-8 flex-1 text-[10px] font-bold" onClick={() => handleSendToDraft(item)}>
                       <Instagram className="mr-1 size-3" /> Criar Post
                     </Button>
                     <Button size="sm" variant="outline" className="h-8 size-8 p-0" asChild>
                       <a href={item.url} target="_blank" rel="noreferrer"><ExternalLink className="size-3" /></a>
                     </Button>
                   </div>
                 </Card>
               ))
             }
           </div>
         </section>
 
         <section className="space-y-4">
           <div className="flex items-center gap-2">
             <Radio className="size-5 text-primary" />
             <h2 className="text-lg font-bold">Mercado</h2>
           </div>
           <div className="space-y-3">
             {loadingTrends ? [1,2,3].map(i => <Card key={i} className="h-28 animate-pulse bg-muted/50" />) : 
               trendItems?.map((item) => (
                 <Card key={item.id} className="p-4 transition-all hover:border-primary/50">
                   <div className="flex flex-col gap-2">
                     <div className="flex items-center justify-between">
                       <Badge variant="secondary" className="text-[10px]">{item.source_name}</Badge>
                       <div className="flex items-center gap-1 text-[10px] font-bold text-amber-500">🔥 {item.dopamine_score}</div>
                     </div>
                     <h3 className="line-clamp-1 text-sm font-bold">{item.title}</h3>
                     <Button variant="ghost" size="sm" className="mt-2 h-7 w-full gap-1 text-[10px]" onClick={() => handleSendToDraft(item)}>
                       Transformar <ArrowRight className="size-3" />
                     </Button>
                   </div>
                 </Card>
               ))
             }
           </div>
         </section>
       </div>
     </div>
   );
 }