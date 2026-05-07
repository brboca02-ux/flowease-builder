  import { useState, useEffect } from "react";
   import { TrendingUp, Radio, Zap, ArrowRight, BarChart3, Globe, Users, Instagram, ExternalLink, RefreshCw } from "lucide-react";
  import { Card, CardContent } from "@/components/ui/card";
 import { Button } from "@/components/ui/button";
 import { Badge } from "@/components/ui/badge";
  import { useTrendingTermSignals, useViralNews, useTrendItems, CATEGORY_META } from "@/lib/agenda-api";
 import { cn } from "@/lib/utils";
 import { toast } from "sonner";
 import { useNavigate } from "@tanstack/react-router";
  import { Input } from "@/components/ui/input";
  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
   import { X, Filter, Brain } from "lucide-react";
  import { QueryFallback } from "@/components/ui/query-fallback";
   import { TrendAutomationStatus } from "@/components/trends/TrendAutomationStatus";
 
 type InsightType = "educational" | "strategic" | "opportunity" | "authority";

  interface InsightFilters {
    origin: string;
    category: string;
    service: string;
    minScore: number;
    type: string;
  }

  const PERSISTENCE_KEY = "infinda_insights_filters_v2";
 
 export default function Insights() {
   const navigate = useNavigate();
    const { data: rankedTrends, isLoading: loadingRanked, refresh: refreshTrends, isRefetching: refetchingTrends } = useTrendingTermSignals();
    const { data: viralNews, isLoading: loadingViral, refresh: refreshViral, isRefetching: refetchingViral } = useViralNews();
   const { data: trendItems, isLoading: loadingTrends } = useTrendItems();
 
    const [filters, setFilters] = useState<InsightFilters>(() => {
      const saved = localStorage.getItem(PERSISTENCE_KEY);
      return saved ? JSON.parse(saved) : {
        origin: "all",
        category: "all",
        service: "all",
        minScore: 0,
        type: "all"
      };
    });

    useEffect(() => {
      localStorage.setItem(PERSISTENCE_KEY, JSON.stringify(filters));
    }, [filters]);

    const clearFilters = () => {
      setFilters({
        origin: "all",
        category: "all",
        service: "all",
        minScore: 0,
        type: "all"
      });
    };

    const filterItems = (items: any[] | undefined, origin: string) => {
      if (!items) return [];
      return items.filter(item => {
        const matchesOrigin = filters.origin === "all" || origin === filters.origin;
        const score = item.score || item.viralScore || item.dopamine_score || 0;
        const matchesScore = score >= filters.minScore;
        // Adicionar outros critérios conforme necessário
        return matchesOrigin && matchesScore;
      });
    };
 
    const handleSendToDraft = async (item: any, isBatch = false) => {
      const title = item.termo || item.title || "Insight de Presença Digital";
     const context = item.contexto || item.summary || item.contentAngle || "";
     const source = item.origem || item.source || "TrendHub";
     
    const toastId = toast.loading("Preparando insight para o Motor de Conteúdo...");
    
    const { useRevisaoHumanaStore } = await import("@/stores/revisaoHumanaStore");
    const store = useRevisaoHumanaStore.getState();
    
      try {
        const payload: any = {
          sourceId: item.id || `insight-${Date.now()}`,
          title: title,
          copy: context,
          category: filters.category !== "all" ? filters.category : (item.category || "Estratégico"),
          format: item.recommendedFormat || "Instagram Feed",
          prompt: item.actionPath ? `Contexto adicional da fonte: ${item.actionPath}` : "",
          sourceTrendId: item.id && item.id.length === 36 ? item.id : undefined,
          isViralOpportunity: item.viralScore > 80 || item.score > 80,
        };

        const result = await store.sendToReview(payload);

        if (result.ok) {
          if (!isBatch) {
            toast.success("Insight enviado para a esteira Acelera IA!", { id: toastId });
            navigate({
              to: "/agenda/acelera-ia",
              search: { tab: "drafts", draftId: result.item.id }
            });
          }
          return result.item;
        } else {
          throw new Error("Falha ao criar rascunho no store.");
        }
      } catch (err) {
      console.error("[Insights] Erro ao enviar para draft:", err);
      toast.error("Não foi possível enviar o rascunho. Tente novamente.", { id: toastId });
      
      // Fallback: Navigation only if direct store creation fails
      navigate({
        to: "/agenda/acelera-ia",
        search: { tab: "drafts" }
      });
    }
   };
 
    const filteredRanked = filterItems(rankedTrends, "trends");
    const filteredViral = filterItems(viralNews, "viral");
 
    const handleGlobalRefresh = async () => {
      toast.promise(Promise.all([refreshTrends(), refreshViral()]), {
        loading: "Sincronizando tendências com seu perfil...",
        success: "Insights atualizados com sucesso!",
        error: "Falha ao atualizar insights."
      });
    };
    const filteredMarket = filterItems(trendItems, "market");

    const handleBatchProcess = async () => {
      const topItems = [
        ...filteredRanked.slice(0, 2),
        ...filteredViral.slice(0, 2)
      ].filter(item => (item.score || item.viralScore) > 85);

      if (topItems.length === 0) {
        toast.error("Nenhum sinal com score > 85 para geração em lote.");
        return;
      }

      const toastId = toast.loading(`Processando ${topItems.length} sinais em lote...`);
      
      try {
        for (const item of topItems) {
          await handleSendToDraft(item, true);
        }
        
        toast.success(`${topItems.length} rascunhos criados na esteira!`, { id: toastId });
        navigate({ to: "/agenda/acelera-ia", search: { tab: "drafts" } });
      } catch (err) {
        toast.error("Erro no processamento em lote.", { id: toastId });
      }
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

        <TrendAutomationStatus />
  
         {/* Seção de Filtros */}
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-primary">
                  <Filter className="size-4" /> Filtros de Inteligência
                </div>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleGlobalRefresh} 
                  disabled={refetchingTrends || refetchingViral}
                  className="h-7 text-[10px] font-bold gap-2 bg-background border-primary/30"
                >
                  <RefreshCw className={cn("size-3", (refetchingTrends || refetchingViral) && "animate-spin")} />
                  ATUALIZAR LISTA
                </Button>
              </div>
              {(filters.origin !== "all" || filters.minScore > 0) && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="h-7 text-xs gap-1">
                  <X className="size-3" /> Limpar Filtros
                 </Button>
               )}
               {(filteredRanked.length > 0 || filteredViral.length > 0) && (
                 <Button 
                   variant="outline" 
                   size="sm" 
                   onClick={handleBatchProcess} 
                   className="h-7 text-[10px] font-bold gap-2 bg-amber-500/10 border-amber-500/30 text-amber-600">
                   <Zap className="size-3" /> GERAR EM LOTE (TOP)
                </Button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-muted-foreground">Origem</label>
                <Select value={filters.origin} onValueChange={(v) => setFilters(f => ({ ...f, origin: v }))}>
                  <SelectTrigger className="h-9 bg-background">
                    <SelectValue placeholder="Todas as origens" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as origens</SelectItem>
                    <SelectItem value="trends">Sinais do Google</SelectItem>
                    <SelectItem value="viral">Oportunidades Virais</SelectItem>
                    <SelectItem value="market">Inteligência de Mercado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-muted-foreground">Categoria Editorial</label>
                <Select value={filters.category} onValueChange={(v) => setFilters(f => ({ ...f, category: v }))}>
                  <SelectTrigger className="h-9 bg-background">
                    <SelectValue placeholder="Todas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <SelectItem key={key} value={key}>{meta.emoji} {meta.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-muted-foreground">Relevância Mínima</label>
                <Input 
                  type="number" 
                  value={filters.minScore} 
                  onChange={e => setFilters(f => ({ ...f, minScore: Number(e.target.value) }))}
                  className="h-9 bg-background"
                />
              </div>
              <div className="flex items-end">
                <div className="text-[10px] font-medium text-muted-foreground bg-background px-3 py-2 rounded-md border w-full text-center">
                  {filteredRanked.length + filteredViral.length + filteredMarket.length} resultados encontrados
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

       <div className="grid gap-8 lg:grid-cols-3">
         <section className="space-y-4">
           <div className="flex items-center gap-2">
             <BarChart3 className="size-5 text-indigo-500" />
             <h2 className="text-lg font-bold">Termos em Alta</h2>
           </div>
           <div className="space-y-3">
              {loadingRanked ? [1,2,3].map(i => <Card key={i} className="h-24 animate-pulse bg-muted/50" />) :
               filteredRanked.length === 0 ? (
                 <QueryFallback type="empty" title="Nenhum termo" message="Tente ajustar os filtros de busca." className="py-10" />
               ) :
                filteredRanked.map((item, idx) => (
                 <Card key={idx} className="group relative overflow-hidden p-4 transition-all hover:border-primary/50">
                   <div className="flex flex-col gap-2">
                     <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge className={cn("text-[9px] font-black uppercase", item.prioridade === "urgente" ? "bg-rose-500" : "bg-slate-500")}>{item.score}%</Badge>
                          {item.matchLevel === "high" && <Badge variant="outline" className="text-[8px] border-amber-500/50 text-amber-600 bg-amber-50">MATCH ALTO</Badge>}
                        </div>
                       <div className="flex gap-1">
                          {item.fontes.map((f: string) => (
                           f === "trends" ? <Globe key={f} className="size-3 text-blue-500" /> :
                           f === "news" ? <TrendingUp key={f} className="size-3 text-emerald-500" /> :
                           <Users key={f} className="size-3 text-pink-500" />
                         ))}
                       </div>
                     </div>
                      <h3 className="text-sm font-bold leading-tight flex items-center gap-2">
                        {item.termo}
                         {item.isGeneric === false && <Zap className="size-3 text-amber-500 fill-amber-500" />}
                      </h3>
                      {item.matchedTerms?.length > 0 && (
                        <p className="text-[10px] text-muted-foreground line-clamp-1 italic">
                          Match: {item.matchedTerms.slice(0, 2).join(", ")}
                        </p>
                      )}
                      {item.problem && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2 mt-1 bg-muted/30 p-1.5 rounded border border-muted">
                          {item.problem}
                        </p>
                      )}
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
               filteredViral.length === 0 ? (
                 <QueryFallback type="empty" title="Sem virais" message="Fique de olho, novas tendências surgem a qualquer momento." className="py-10" />
               ) :
                filteredViral.map((item) => (
                 <Card key={item.id} className="flex flex-col border-amber-500/20 bg-gradient-to-br from-background to-amber-500/5 p-4 transition-all hover:border-amber-500/50">
                   <div className="mb-2 flex items-start justify-between gap-2">
                     <Badge className="bg-amber-500 text-[10px] font-black uppercase tracking-wider">Score {item.viralScore}</Badge>
                     <span className="text-[10px] text-muted-foreground">{item.source}</span>
                   </div>
                    <h3 className="line-clamp-2 text-sm font-bold leading-snug flex items-center gap-2">
                      {item.title}
                      {item.isGeneric === false && <Zap className="size-3 text-amber-500 fill-amber-500 flex-shrink-0" />}
                    </h3>
                    {item.matchedTerms?.length > 0 && (
                      <p className="text-[10px] text-muted-foreground line-clamp-1 italic mt-1">
                        Match: {item.matchedTerms.slice(0, 2).join(", ")}
                      </p>
                    )}
                    {item.problem && (
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-2 bg-amber-500/5 p-1.5 rounded border border-amber-500/10">
                        {item.problem}
                      </p>
                    )}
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
               filteredMarket.length === 0 ? (
                 <QueryFallback type="empty" title="Sem inteligência" message="Nenhum sinal de mercado capturado com estes filtros." className="py-10" />
               ) :
                filteredMarket.map((item) => (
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