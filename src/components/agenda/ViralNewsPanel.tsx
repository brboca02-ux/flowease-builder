import { useViralNews, useScrapeTrend, useContentProfile, useLogSignalInteraction } from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  TrendingUp, 
  ExternalLink, 
  AlertCircle, 
  Zap, 
  Instagram, 
  Clock, 
  CheckCircle2,
  Copy,
  ChevronRight,
  MessageSquare,
    ArrowRight,
    Info,
    Lock,
    Target
  } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useEffect, useRef } from "react";

export function ViralNewsPanel() {
  const { data: news, isLoading, error, refetch } = useViralNews();
  const { start: startScrape, state: scrapeState } = useScrapeTrend();
  const { data: profile } = useContentProfile();
  const { mutate: logInteraction } = useLogSignalInteraction();
  const navigate = useNavigate();
  const loggedNews = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (news) {
      news.forEach(item => {
        if (!loggedNews.current.has(item.id)) {
          logInteraction({
            signal_id: item.id,
            signal_type: 'news',
            match_score: item.matchScore || 0,
            match_level: item.matchLevel as any || 'low',
            problem: item.problem || '',
            impact: item.impact || '',
            solution: item.solution || '',
            action: item.action || '',
             action_path: item.actionPath || '',
             clicked: false,
             matched_terms: item.matchedTerms,
             semantic_score: item.semanticCoverage?.score,
             context_reliability: item.contextReliability
           });
          loggedNews.current.add(item.id);
        }
      });
    }
  }, [news, logInteraction]);

  const handleGeneratePost = async (item: any) => {
    const toastId = toast.loading("Preparando rascunho estratégico da notícia...");
    
    try {
      const { useRevisaoHumanaStore } = await import("@/stores/revisaoHumanaStore");
      const store = useRevisaoHumanaStore.getState();

      // Construímos uma copy inicial rica com base no diagnóstico da notícia
      const initialCopy = [
        `Notícia: ${item.title}`,
        "",
        `Problema: ${item.problem}`,
        `Impacto: ${item.impact}`,
        `Solução: ${item.solution}`,
        "",
        `Sugestão de Gancho: ${item.hookSuggestions?.[0] || ""}`,
        "",
        `Fonte: ${item.source} (${item.url})`
      ].join("\n");

      const result = await store.sendToReview({
        sourceId: item.id,
        title: item.title,
        copy: initialCopy,
        category: "Viral",
        format: item.recommendedFormat || "Instagram Feed",
        prompt: `Gerar post baseado na notícia viral: ${item.title}. URL: ${item.url}`
      });

      if (result.ok) {
        toast.success("Rascunho criado com sucesso!", { id: toastId });
        
        navigate({ 
          to: "/agenda/acelera-ia" as any,
          search: { tab: 'drafts', draftId: result.item.id } as any
        });
      } else {
        throw new Error("Falha ao criar rascunho na esteira.");
      }
    } catch (err) {
      console.error("[ViralNewsPanel] Erro ao gerar post:", err);
      toast.error("Falha ao preparar rascunho. Tente abrir o editor manualmente.", { id: toastId });
      
      navigate({ 
        to: "/agenda/acelera-ia" as any,
        search: { tab: 'drafts' } as any
      });
    }
  };

  const handleCopyHook = (hook: string) => {
    void navigator.clipboard.writeText(hook);
    toast.success("Gancho copiado!");
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case "explosivo": return "bg-red-500 text-white border-none animate-pulse";
      case "alto": return "bg-orange-500 text-white border-none";
      case "medio": return "bg-amber-500 text-white border-none";
      default: return "bg-slate-500 text-white border-none";
    }
  };

  if (isLoading) {
    return (
      <Card className="p-12 flex flex-col items-center justify-center space-y-4 bg-muted/20 border-dashed">
        <div className="p-3 bg-primary/10 rounded-full">
          <TrendingUp className="size-8 text-primary animate-pulse" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-sm font-bold uppercase tracking-wider text-primary">Detectando notícias virais...</p>
          <p className="text-xs text-muted-foreground">Analizando relevância para {profile?.niche || "seu perfil"}</p>
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-8 border-rose-200 bg-rose-50 flex flex-col items-center justify-center space-y-3">
        <AlertCircle className="size-8 text-rose-500" />
        <p className="text-sm font-medium text-rose-800">Falha ao coletar notícias virais</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar novamente</Button>
      </Card>
    );
  }

  if (!news || news.length === 0) {
    return (
      <Card className="p-8 flex flex-col items-center justify-center space-y-3 text-center">
        <TrendingUp className="size-8 text-muted-foreground opacity-50" />
        <p className="text-sm text-muted-foreground">Nenhuma notícia de alto impacto detectada no momento.</p>
        <Button variant="ghost" size="sm" onClick={() => void refetch()}>Atualizar agora</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Zap className="size-5 text-amber-500 fill-amber-500" />
          <h3 className="text-lg font-bold tracking-tight">Viral Detector</h3>
        </div>
        <div className="flex items-center gap-3">
          {profile?.is_adapted ? (
            <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200 gap-1 h-6">
              <Target className="size-3" /> PERFIL ADAPTADO
            </Badge>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 gap-1 h-6">
                    <AlertCircle className="size-3" /> PERFIL INCOMPLETO
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p className="text-xs">Confirme seu perfil para receber alertas de viralização 100% aderentes ao seu nicho.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <Badge variant="outline" className="font-mono text-[10px] uppercase hidden sm:flex h-6">
            Live Analysis
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {news.map((item) => (
          <Card key={item.id} className="overflow-hidden flex flex-col border-amber-500/20 bg-gradient-to-br from-white to-amber-50/30 dark:from-slate-950 dark:to-amber-950/10 hover:shadow-md transition-all">
            <div className="p-4 space-y-3 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge className={cn("text-[10px] font-black uppercase tracking-widest", getLevelColor(item.viralLevel))}>
                    {item.viralLevel} ({item.viralScore})
                  </Badge>
                  {item.matchLevel === "high" && (
                    <Badge variant="outline" className="text-[9px] font-bold bg-amber-100 text-amber-800 border-amber-200">
                      OPORTUNIDADE REAL
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-medium">
                  <Clock className="size-3" /> 
                  <span className={cn(
                    "uppercase font-black",
                    item.urgency === 'imediata' ? "text-rose-500" :
                    item.urgency === 'alta' ? "text-orange-500" : ""
                  )}>
                    {item.urgency}
                  </span>
                </div>
              </div>

              <h4 className="font-bold leading-tight group">
                <a 
                  href={item.url} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="hover:text-primary transition-colors flex items-center gap-1.5"
                >
                  {item.title}
                  <ExternalLink className="size-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              </h4>

              {/* Novo Bloco de Diagnóstico */}
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-rose-600 uppercase flex items-center gap-1">
                      <AlertCircle className="size-3" /> Problema
                    </p>
                    <div className="space-y-0.5">
                      <p className="text-[11px] leading-tight text-foreground font-bold">
                        {item.problem}
                      </p>
                      <div className="flex items-center gap-1">
                        <Zap className="size-2.5 text-amber-500" />
                        <p className="text-[10px] text-slate-500 leading-tight italic">
                          Impacto: {item.impact}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-emerald-600 uppercase flex items-center gap-1">
                      <CheckCircle2 className="size-3" /> Como Resolver
                    </p>
                    <p className="text-[11px] leading-tight text-slate-600 font-medium">
                      {item.solution}
                    </p>
                  </div>
                </div>
                {item.reason && (
                  <p className="text-[9px] text-indigo-500 font-bold uppercase tracking-tighter flex items-center gap-1">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger><Info className="size-2.5" /></TooltipTrigger>
                        <TooltipContent side="bottom" className="text-[10px] max-w-[200px]">
                           Por que esse sinal apareceu?
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                    {item.reason}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <div className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary border border-primary/20 uppercase tracking-tighter">
                    {item.recommendedFormat}
                  </div>
                  <span className="text-[10px] text-muted-foreground italic font-medium line-clamp-1">
                    &bull; {item.contentAngle}
                  </span>
                </div>

                <div className="bg-amber-100/50 dark:bg-amber-900/20 rounded-lg p-2.5 border border-amber-200/50">
                  <p className="text-[10px] font-bold text-amber-800 dark:text-amber-400 uppercase mb-1 flex items-center gap-1">
                    <MessageSquare className="size-3" /> Ganchos de alta conversão
                  </p>
                  <div className="space-y-1">
                    {item.hookSuggestions.map((hook, i) => (
                      <div key={i} className="group/hook flex items-center justify-between gap-2 text-[11px] py-1 border-b border-amber-200/30 last:border-0">
                        <span className="text-muted-foreground leading-snug line-clamp-1">{hook}</span>
                        <button 
                          onClick={() => handleCopyHook(hook)}
                          className="opacity-0 group-hover/hook:opacity-100 transition-opacity p-1 hover:bg-amber-200 rounded"
                        >
                          <Copy className="size-3 text-amber-700" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {item.saturated && (
                <div className="flex items-center gap-1.5 text-[10px] text-rose-600 bg-rose-50 dark:bg-rose-950/30 p-1.5 rounded border border-rose-100 dark:border-rose-900/50">
                  <AlertCircle className="size-3 shrink-0" />
                  <span className="font-medium">Saturação Detectada: {item.saturationReason}</span>
                </div>
              )}
            </div>

            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border-t flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground font-bold uppercase">{item.source}</span>
              </div>
               <div className="flex gap-2">
                 <AccessControl mode="disable">
                   <Button 
                     variant="outline"
                     size="sm" 
                     className="h-8 gap-1 text-[10px] font-bold uppercase tracking-wider"
                     onClick={() => {
                       logInteraction({
                         signal_id: item.id,
                         signal_type: 'news',
                         match_score: item.matchScore || 0,
                         match_level: item.matchLevel as any || 'low',
                         problem: item.problem || '',
                         impact: item.impact || '',
                         solution: item.solution || '',
                          action: item.action || '',
                          action_path: item.actionPath || '',
                          clicked: true,
                          matched_terms: item.matchedTerms,
                          semantic_score: item.semanticCoverage?.score,
                          context_reliability: item.contextReliability
                        });
                            const rawPath = item.actionPath || "/agenda/acelera-ia";
                            // Ensure we don't have query params in the path string for navigate.to
                            const cleanPath = rawPath.split('?')[0];
                            const targetPath = cleanPath.startsWith("/agenda") ? cleanPath : `/agenda${cleanPath}`;
                            
                            navigate({ 
                              to: targetPath as any,
                              search: (prev: any) => ({
                                ...prev,
                                tab: 'drafts',
                                source: 'viral_news',
                                signalId: item.id
                              })
                            });
                     }}
                   >
                     {item.action} <ArrowRight className="size-3" />
                   </Button>
                 </AccessControl>
                 <AccessControl mode="disable">
                   <Button 
                     size="sm" 
                     className="h-8 gap-1 text-[10px] font-bold uppercase tracking-wider"
                     onClick={() => handleGeneratePost(item)}
                   >
                     <Instagram className="size-3" /> Gerar Post
                     <ChevronRight className="size-3" />
                   </Button>
                 </AccessControl>
               </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}