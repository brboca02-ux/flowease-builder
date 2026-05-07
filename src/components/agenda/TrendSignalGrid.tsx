import { useTrendingTermSignals, useContentProfile, useLogSignalInteraction } from "@/lib/agenda-api";
import { AccessControl } from "../auth/AccessControl";
import { getProfileFingerprint } from "@/lib/profile-utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
  import { TrendingUp, RefreshCw, BarChart3, Users, Globe, Flame, AlertCircle, CheckCircle2, ArrowRight, Zap, Info, ShieldAlert, TrendingDown, Landmark, UserCheck, BookOpen, Fingerprint, Search, Loader2, Target, Youtube, MessageSquare, Library, HelpCircle } from "lucide-react";
   const getImpactIcon = (level?: string) => {
     switch (level) {
       case 'financeiro': return <Landmark className="size-3 text-emerald-500" />;
       case 'reputacional': return <UserCheck className="size-3 text-purple-500" />;
       case 'estrategico': return <TrendingUp className="size-3 text-indigo-500" />;
       default: return <Zap className="size-3 text-amber-500" />;
     }
   };

import { cn } from "@/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
 import { useEffect, useRef, useState, useMemo } from "react";
 import { toast } from "sonner";

 export function TrendSignalGrid() {
   const { data: signals, isLoading, refresh, isRefetching } = useTrendingTermSignals();
  const { data: profile, isFetching: isProfileFetching } = useContentProfile();
  const { mutate: logInteraction } = useLogSignalInteraction();
  const navigate = useNavigate();
  const loggedSignals = useRef<Set<string>>(new Set());
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [lastExternalUpdate, setLastExternalUpdate] = useState<Date | null>(null);
  const prevSignalsRef = useRef<string>("");
  const [isReranking, setIsReranking] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastFingerprintRef = useRef<string>("");
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 8;
 
  const handleRefresh = async (isAutoRefresh = false) => {
    if (isRefreshing || isRefetching) return;
    setIsRefreshing(true);
    try {
      await refresh(!isAutoRefresh);
      const now = new Date();
      setLastUpdated(now);
      if (!isAutoRefresh) {
        setLastExternalUpdate(now);
        toast.success("Radar de diagnóstico atualizado.");
      }
      setPage(1);
    } catch (error) {
      console.error("[TrendSignalGrid] Erro ao atualizar:", error);
      toast.error("Falha ao atualizar o radar.");
    } finally {
      setIsRefreshing(false);
    }
  };
 
  // Detect profile/niche change and trigger reranking UI state
  const currentFingerprint = useMemo(() => {
    return getProfileFingerprint(profile);
  }, [profile]);

  useEffect(() => {
    if (profile && lastFingerprintRef.current !== "" && lastFingerprintRef.current !== currentFingerprint) {
      setIsReranking(true);
      // Trigger background refresh for new niche
      handleRefresh(true).finally(() => {
        setTimeout(() => setIsReranking(false), 800);
      });
    }
    lastFingerprintRef.current = currentFingerprint;
  }, [currentFingerprint, profile]);

  useEffect(() => {
    if (signals) {
      prevSignalsRef.current = JSON.stringify(signals);
      const now = new Date();
      if (!lastUpdated) setLastUpdated(now);
      if (!lastExternalUpdate) setLastExternalUpdate(now);
    }
  }, [signals]);

  useEffect(() => {
    if (signals) {
      signals.forEach((signal: any) => {
        if (!loggedSignals.current.has(signal.termo)) {
          logInteraction({
            signal_id: signal.termo,
            signal_type: 'trend',
            match_score: signal.matchScore || 0,
            match_level: signal.matchLevel as any || 'low',
            problem: signal.problem || '',
            impact: signal.impact || '',
            solution: signal.solution || '',
            action: signal.action || '',
            action_path: signal.actionPath || '',
            clicked: false,
            matched_terms: signal.matchedTerms,
            semantic_score: signal.semanticCoverage?.score,
            context_reliability: signal.contextReliability
          });
          loggedSignals.current.add(signal.termo);
        }
      });
    }
  }, [signals, logInteraction]);

  const paginatedSignals = useMemo(() => {
    if (!signals) return [];
    return signals.slice(0, page * ITEMS_PER_PAGE);
  }, [signals, page]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => (
          <Card key={i} className="h-32 animate-pulse bg-muted/50" />
        ))}
      </div>
    );
  }

  const hasMore = (signals?.length || 0) > paginatedSignals.length;
 
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between bg-white dark:bg-slate-950 p-3 rounded-lg border border-indigo-100/50 shadow-sm sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <ShieldAlert className="size-5 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-tight text-indigo-900 dark:text-indigo-100">
                Radar de Diagnósticos (Prioritário)
              </h3>
              <p className="text-[10px] text-muted-foreground font-medium uppercase mt-0.5">
                Alertas acionáveis {profile?.niche && <>para <span className="text-indigo-600 dark:text-indigo-400 font-bold">{profile.niche}</span></>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {(!profile?.is_adapted) && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 gap-1 hidden md:flex">
                      <AlertCircle className="size-3" /> Sinais Genéricos
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    <p className="text-xs">Complete e confirme seu perfil para ver diagnósticos mais precisos e personalizados para seu negócio.</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-2">
                {profile?.is_adapted ? (
                  <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200 gap-1 h-6">
                    <Target className="size-3" /> PERFIL ADAPTADO
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 gap-1 h-6">
                    <AlertCircle className="size-3" /> PERFIL INCOMPLETO
                  </Badge>
                )}
                <button 
                  onClick={() => handleRefresh(false)}
                  disabled={isRefetching}
                  className={cn(
                    "text-[10px] font-bold uppercase flex items-center gap-1.5 px-2 py-1 rounded-md transition-all",
                    isRefetching 
                      ? "text-indigo-400 bg-indigo-50 animate-pulse cursor-not-allowed" 
                      : "text-muted-foreground hover:text-indigo-600 hover:bg-indigo-50"
                  )}
                >
                  {isRefetching ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3" />
                  )}
                  {isRefetching ? "Buscando..." : "Atualizar"}
                </button>
              </div>
              {lastExternalUpdate && (
                <span className="text-[8px] text-muted-foreground/60 font-medium uppercase">
                  Sincronização externa: {lastExternalUpdate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </div>
          </div>
        </div>

        {(isReranking || isProfileFetching) && (
          <div className="flex items-center gap-2 bg-indigo-50/50 dark:bg-indigo-950/20 p-2 rounded-md border border-indigo-100/50 animate-in fade-in duration-300">
            <Loader2 className="size-3 text-indigo-500 animate-spin" />
            <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
              Ajustando sinais para seu novo nicho...
            </span>
          </div>
        )}
      </div>

      <div className={cn(
        "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 transition-opacity duration-300",
        (isReranking || isProfileFetching) ? "opacity-40 grayscale-[0.5]" : "opacity-100"
      )}>
         {paginatedSignals.map((signal: any, idx: number) => (
           <Card 
             key={idx} 
             className={cn(
               "flex flex-col border-indigo-500/10 hover:border-indigo-500/40 transition-all group relative overflow-hidden bg-gradient-to-br from-white to-indigo-50/20 dark:from-slate-950 dark:to-indigo-950/10",
               signal.matchScore && signal.matchScore > 80 && "ring-2 ring-indigo-500/20 border-indigo-500/30 shadow-lg shadow-indigo-500/5"
             )}
           >
            <div className="p-4 space-y-3 flex-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                   <div className="flex items-center gap-1">
                     <Badge className={cn(
                       "text-[9px] font-black uppercase",
                       signal.prioridade === "critica" ? "bg-red-600 animate-pulse" :
                       signal.prioridade === "urgente" ? "bg-rose-500" : 
                       signal.prioridade === "alta" ? "bg-orange-500" : "bg-slate-500"
                     )}>
                       {Math.round(signal.score)} pts
                     </Badge>
                     {signal.prioridade === "critica" && (
                       <ShieldAlert className="size-3 text-red-600" />
                     )}
                   </div>
                  {signal.matchLevel === "high" && (
                    <Badge variant="outline" className="text-[9px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
                      MATCH ALTO
                    </Badge>
                  )}
                </div>
                 <div className="flex items-center gap-2">
                    {signal.contextReliability === "low" ? (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger>
                            <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/30 px-1.5 py-0.5 rounded border border-amber-200/50">
                               <Fingerprint className="size-3 text-amber-500 animate-pulse" />
                               <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400">COBERTURA BAIXA</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="text-[10px] max-w-[200px]">
                            <p className="font-bold mb-1">Contexto Semântico Reduzido</p>
                            <p>Este sinal pode ser menos assertivo pois seu nicho/oferta possui baixa cobertura no dicionário de sinais atual.</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger>
                             <div className="flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/30 px-1.5 py-0.5 rounded border border-indigo-200/50">
                               <CheckCircle2 className="size-3 text-indigo-500" />
                               <span className="text-[9px] font-bold text-indigo-700 dark:text-indigo-400">COBERTURA ALTA</span>
                             </div>
                          </TooltipTrigger>
                          <TooltipContent className="text-[10px]">
                            <p className="font-bold">Dicionário Consistente</p>
                            <p>Alta precisão na identificação de temas para seu nicho.</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )}
                    <div className="flex gap-1.5 items-center">
                      {signal.fontes.includes("trends") && <Globe className="size-3 text-blue-500" />}
                      {signal.fontes.includes("news") && <TrendingUp className="size-3 text-emerald-500" />}
                      {signal.fontes.includes("youtube") && <Youtube className="size-3 text-red-500" />}
                      {signal.fontes.includes("reddit") && <MessageSquare className="size-3 text-orange-500" />}
                      {signal.fontes.includes("wikimedia") && <Library className="size-3 text-slate-700" />}
                      {signal.fontes.includes("stack_exchange") && <HelpCircle className="size-3 text-blue-600" />}
                      {signal.fontes.includes("social") && <Users className="size-3 text-pink-500" />}
                    </div>
                 </div>
              </div>
              
               <div className="space-y-1.5">
                 <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold leading-tight group-hover:text-primary transition-colors flex-1">
                      {signal.termo}
                    </p>
                    <div className="flex flex-col items-end">
                      <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400">{Math.round(signal.matchScore || 0)}%</span>
                      <span className="text-[8px] text-muted-foreground font-bold uppercase">Match</span>
                    </div>
                 </div>
                    {signal.reason && (
                      <div className="mt-2 pt-2 border-t border-indigo-100/50 dark:border-indigo-900/30">
                        <p className="text-[9px] text-muted-foreground leading-tight italic">
                          <span className="font-bold uppercase not-italic text-indigo-500/70 mr-1">Explicação:</span>
                          {signal.reason}
                        </p>
                      </div>
                    )}
                <div className="space-y-2 py-1">
                  <div className="flex items-start gap-1.5">
                    <AlertCircle className="size-3 text-rose-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                       <p className="text-[11px] text-foreground leading-tight font-bold group-hover:text-primary transition-colors">
                        {signal.problem}
                      </p>
                       <div className="flex items-start gap-1 bg-muted/30 p-1.5 rounded-sm border border-muted/50">
                          <div className="mt-0.5">{getImpactIcon(signal.impactLevel)}</div>
                         <p className="text-[10px] text-muted-foreground leading-tight italic">
                           <span className="font-bold text-[9px] uppercase not-italic">Impacto:</span> {signal.impact}
                        </p>
                      </div>
                    </div>
                  </div>

                   <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className={cn(
                        "text-[8px] px-1 py-0 h-4 uppercase font-bold",
                        signal.urgency === 'instantanea' ? "border-red-600 text-red-600 bg-red-50" :
                        signal.urgency === 'imediata' ? "border-rose-500 text-rose-500 bg-rose-50" :
                        signal.urgency === 'alta' ? "border-orange-500 text-orange-500 bg-orange-50" :
                        "border-slate-300 text-slate-500"
                      )}>
                        Urgência: {signal.urgency}
                      </Badge>
 
                      {signal.dna_filter_status && (
                        <Badge className={cn(
                          "text-[8px] px-1 py-0 h-4 uppercase font-bold",
                          signal.dna_filter_status === 'approved' ? "bg-emerald-600" :
                          signal.dna_filter_status === 'warning' ? "bg-amber-600" : "bg-red-600"
                        )}>
                          DNA: {signal.dna_filter_status}
                        </Badge>
                      )}
                <div className="mt-2 grid grid-cols-3 gap-1 border-t border-indigo-100/50 pt-2">
                   <div className="text-center">
                     <p className="text-[7px] text-muted-foreground uppercase font-black">Relevância</p>
                     <p className="text-[9px] font-bold text-indigo-600">{Math.round(signal.relevance_score || 0)}%</p>
                   </div>
                   <div className="text-center">
                     <p className="text-[7px] text-muted-foreground uppercase font-black">Compatib.</p>
                     <p className="text-[9px] font-bold text-indigo-600">{Math.round(signal.compatibility_score || 0)}%</p>
                   </div>
                   <div className="text-center">
                     <p className="text-[7px] text-muted-foreground uppercase font-black">Saturação</p>
                     <p className="text-[9px] font-bold text-rose-600">{Math.round(signal.saturation_score || 0)}%</p>
                   </div>
                </div>
 
                      {signal.reason && (
                        <TooltipProvider>
                         <Tooltip>
                           <TooltipTrigger>
                              <Info className="size-3 text-indigo-400 cursor-help" />
                           </TooltipTrigger>
                           <TooltipContent side="bottom" className="text-[10px] max-w-[200px]">
                             <p className="font-bold mb-1">Diagnóstico Semântico</p>
                             <p className="mb-2">{signal.reason}</p>
                             {signal.matchedTerms && signal.matchedTerms.length > 0 && (
                               <div className="border-t border-indigo-200/30 pt-1 mt-1">
                                 <p className="font-bold text-[9px] uppercase text-indigo-300">Termos detectados:</p>
                                 <div className="flex flex-wrap gap-1 mt-1">
                                   {signal.matchedTerms.map((term: string) => (
                                     <span key={term} className="bg-indigo-500/20 px-1 rounded text-indigo-200">
                                       {term}
                                     </span>
                                   ))}
                                 </div>
                               </div>
                             )}
                           </TooltipContent>
                         </Tooltip>
                       </TooltipProvider>
                     )}
                     {signal.semanticCoverage && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger>
                               <Search className="size-3 text-slate-400 hover:text-indigo-400" />
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="text-[10px]">
                              <p className="font-bold">Cobertura: {signal.semanticCoverage.score}%</p>
                              <p className="text-muted-foreground">Temas: {signal.semanticCoverage.matchedThemes.join(', ') || 'nenhum'}</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                     )}
                   </div>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/50 rounded p-2 border border-slate-100 dark:border-slate-800">
                <p className="text-[9px] font-bold text-indigo-700 dark:text-indigo-400 uppercase mb-1 flex items-center gap-1">
                  <CheckCircle2 className="size-2.5" /> Solução Recomendada
                </p>
                <p className="text-[10px] leading-snug text-slate-600 dark:text-slate-400">
                  {signal.solution}
                </p>
              </div>
            </div>
            
            <div className="px-4 py-2 bg-indigo-500/5 border-t border-indigo-500/10 flex items-center justify-between mt-auto">
              <span className="text-[9px] text-muted-foreground font-medium uppercase tracking-tighter">
                {signal.isGeneric ? "Sinal de Mercado" : "Diagnóstico Personalizado"}
              </span>
              <div className="flex gap-2">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-7 text-[10px] font-bold uppercase gap-1 hover:bg-indigo-500 hover:text-white transition-all p-0 px-2"
                  onClick={() => {
                    logInteraction({
                      signal_id: signal.termo,
                      signal_type: 'trend',
                      match_score: signal.matchScore || 0,
                       match_level: signal.matchLevel as any || 'low',
                       problem: signal.problem || '',
                       impact: signal.impact || '',
                       solution: signal.solution || '',
                       action: signal.action || '',
                       action_path: signal.actionPath || '',
                       clicked: true,
                       matched_terms: signal.matchedTerms,
                       semantic_score: signal.semanticCoverage?.score,
                       context_reliability: signal.contextReliability
                    });
                     const rawPath = signal.actionPath || "/agenda/acelera-ia";
                     const cleanPath = rawPath.split('?')[0];
                     navigate({ 
                       to: cleanPath as any,
                       search: { 
                         tab: 'drafts',
                         source: 'trend_signal',
                         signalId: signal.termo
                       } as any
                     });
                  }}
                >
                  Explorar <ArrowRight className="size-2.5" />
                </Button>
                <AccessControl mode="disable">
                  <Button 
                    size="sm" 
                    className="h-7 text-[10px] font-bold uppercase gap-1 bg-amber-500 text-slate-950 hover:bg-amber-600 transition-all px-2 shadow-sm"
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const toastId = toast.loading("Preparando rascunho estratégico...");
                      try {
                        const { useRevisaoHumanaStore } = await import("@/stores/revisaoHumanaStore");
                        const store = useRevisaoHumanaStore.getState();
                        
                        const result = await store.sendToReview({
                          sourceId: `signal-${signal.termo.substring(0, 20)}-${Date.now()}`,
                          title: signal.termo,
                          copy: [
                            `Tópico: ${signal.termo}`,
                            "",
                            `Problema: ${signal.problem}`,
                            `Impacto: ${signal.impact}`,
                            `Solução Recomendada: ${signal.solution}`,
                            "",
                            `Diagnóstico: ${signal.reason || ""}`,
                            `Match: ${Math.round(signal.matchScore || 0)}%`,
                            `Prioridade: ${signal.prioridade || "Média"}`,
                            `Fonte: ${signal.fontes.join(", ")}`
                          ].join("\n"),
                          category: "Tendência",
                          format: "Instagram Feed",
                          prompt: `Gerar post estratégico baseado no radar de sinais: ${signal.termo}. Contexto: ${signal.reason || ""}`
                        });

                        if (result.ok) {
                          toast.success("Rascunho preparado!", { id: toastId });
                          navigate({ 
                            to: "/agenda/acelera-ia" as any, 
                            search: { tab: 'drafts', draftId: result.item.id } as any 
                          });
                        } else {
                          throw new Error("Falha ao salvar rascunho.");
                        }
                      } catch (err) {
                        console.error("[TrendGrid] Erro ao gerar post:", err);
                        toast.error("Falha ao preparar rascunho.", { id: toastId });
                      }
                    }}
                  >
                    <Zap className="size-2.5 fill-current" /> Gerar Post
                  </Button>
                </AccessControl>
              </div>
            </div>

            <div className="absolute bottom-0 left-0 h-0.5 bg-indigo-500/10 w-full">
              <div 
                className="h-full bg-indigo-500 transition-all duration-1000" 
                style={{ width: `${signal.score}%` }} 
              />
            </div>
          </Card>
        ))}
       </div>
 
       {hasMore && (
         <div className="flex justify-center pt-4">
           <Button 
             variant="outline" 
             onClick={() => setPage(p => p + 1)}
             className="text-xs font-bold uppercase gap-2 px-8 border-indigo-200 text-indigo-600 hover:bg-indigo-50"
           >
             Ver mais sinais <ArrowRight className="size-3" />
           </Button>
         </div>
       )}
     </div>
   );
 }
