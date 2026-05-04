import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  RefreshCw, 
  Calendar, 
  CheckCircle2,
  BarChart3,
  AlertCircle, 
  Clock, 
  ShieldCheck,
  Zap,
  ChevronDown,
  ChevronUp,
  Globe,
  Activity,
  ShieldAlert,
  TrendingUp
} from "lucide-react";
   const [metrics, setMetrics] = useState<any[]>([]);
   const [alerts, setAlerts] = useState<any[]>([]);
   const [isGlobalActive, setIsGlobalActive] = useState<boolean>(false);
import { TrendDiagnosticTool } from "@/services/trends/TrendDiagnosticTool";
import { TrendAutomationService } from "@/services/trends/TrendAutomationService";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useContentProfile } from "@/lib/agenda-api";

export function TrendAutomationStatus() {
   const [lastRun, setLastRun] = useState<any>(null);
   const [history, setHistory] = useState<any[]>([]);
  const [quotas, setQuotas] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [diagnosing, setDiagnosing] = useState(false);
  const handleRunDiagnostic = async () => {
    if (!profile) {
      toast.error("Complete seu perfil antes de rodar o diagnóstico.");
      return;
    }
    setDiagnosing(true);
    toast.promise(TrendDiagnosticTool.runSoakTest(profile as any, 2), {
      loading: "Iniciando Soak Test operacional (2 rodadas)...",
      success: (report) => {
        fetchData();
        return `Teste concluído! Score de Qualidade: ${report.qualityScore}%`;
      },
      error: "Falha no diagnóstico.",
      finally: () => setDiagnosing(false)
    });
  };

  const [isExpanding, setIsExpanding] = useState(false);
  const { data: profile } = useContentProfile();

   const fetchData = async () => {
     const [runRes, historyRes, quotaRes, metricsRes, alertsRes, settingsRes] = await Promise.all([
       TrendAutomationService.getLastRun(),
       TrendAutomationService.getRecentRuns(5),
       TrendAutomationService.getQuotasWithStatus(),
       supabase.from('trend_quality_metrics').select('*').order('created_at', { ascending: false }).limit(5),
       supabase.from('trend_automation_alerts').select('*').eq('resolved', false).order('created_at', { ascending: false }).limit(3),
       supabase.from('trend_automation_settings').select('*').eq('key', 'global_capture_active').maybeSingle()
     ]);
     setLastRun(runRes.data);
     setHistory(historyRes.data || []);
     setQuotas(quotaRes);
     setMetrics(metricsRes.data || []);
     setAlerts(alertsRes.data || []);
     setIsGlobalActive(settingsRes.data?.value === 'true' || settingsRes.data?.value === true);
   };
   const handleToggleGlobal = async () => {
     const newState = !isGlobalActive;
     setIsGlobalActive(newState);
     await TrendAutomationService.toggleAutomation(newState);
     toast.success(newState ? "Automação global ativada." : "Automação global pausada.");
     fetchData();
   };
 
   const handleToggleSource = async (source: string, currentState: boolean) => {
     await TrendAutomationService.toggleSource(source, !currentState);
     toast.success(`${source} ${!currentState ? 'ativada' : 'desativada'}.`);
     fetchData();
   };
 

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleRunManual = async () => {
    setLoading(true);
    toast.promise(TrendAutomationService.runWeeklyCapture(profile || undefined), {
      loading: "Iniciando captura de tendências...",
      success: (stats: any) => {
        if (!stats) return "Captura ignorada (automação global desativada).";
        setLastRun(stats);
        return `Captura finalizada: ${stats.signalsCaptured} sinais encontrados.`;
      },
      error: "Falha na captura automática.",
      finally: () => setLoading(false)
    });
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'partial_failure': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'failed': return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      case 'running': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      default: return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
    }
  };

   const nextCapture = lastRun?.next_run_at 
     ? new Date(lastRun.next_run_at).toLocaleString()
     : (lastRun?.started_at 
         ? new Date(new Date(lastRun.started_at).getTime() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString()
         : "Agendado p/ breve");

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-background to-primary/5">
      <CardContent className="p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "rounded-full p-2",
              lastRun?.status === 'running' ? "animate-spin bg-blue-500/20 text-blue-500" : "bg-primary/20 text-primary"
            )}>
              <Zap className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                 <h3 className="text-sm font-bold uppercase tracking-wider">Monitoramento Automático</h3>
                 <Badge 
                   variant="outline" 
                   className={cn("text-[10px] font-bold cursor-pointer transition-all hover:opacity-80", isGlobalActive ? statusColor(lastRun?.status) : "bg-slate-500/10 text-slate-500 border-slate-500/20")}
                   onClick={handleToggleGlobal}
                 >
                   {lastRun?.status === 'running' ? 'EXECUTANDO' : isGlobalActive ? 'ATIVO' : 'PAUSADO'}
                 </Badge>
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                <Calendar className="size-3" /> Próxima captura prevista: <span className="font-medium text-foreground">{nextCapture}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Última Execução</p>
              <p className="text-xs font-medium">
                {lastRun?.started_at ? new Date(lastRun.started_at).toLocaleString() : 'Nenhuma ainda'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button 
                size="sm" 
                variant="ghost" 
                className="h-8 gap-2 hover:bg-primary/10" 
                onClick={handleRunDiagnostic}
                disabled={diagnosing || loading || lastRun?.status === 'running'}
              >
                <Activity className={cn("size-3", diagnosing && "animate-pulse")} />
                Diagnóstico
              </Button>
              <Button 
                size="sm" 
                variant="outline" 
                className="h-8 gap-2 bg-background" 
                onClick={handleRunManual}
                disabled={loading || diagnosing || lastRun?.status === 'running'}
              >
                <RefreshCw className={cn("size-3", loading && "animate-spin")} />
                Forçar Agora
              </Button>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0"
              onClick={() => setIsExpanding(!isExpanding)}
            >
              {isExpanding ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          </div>
        </div>

        {/* Alertas Ativos */}
        {alerts.length > 0 && (
          <div className="mt-4 p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg animate-pulse">
            <div className="flex items-center gap-2 text-rose-500 text-xs font-bold mb-2">
              <ShieldAlert className="size-4" /> INCIDENTES OPERACIONAIS ATIVOS
            </div>
            <div className="space-y-1">
              {alerts.map(alert => (
                <p key={alert.id} className="text-[10px] text-rose-500/90 leading-tight">
                  • {alert.message} ({new Date(alert.created_at).toLocaleTimeString()})
                </p>
              ))}
            </div>
          </div>
        )}

        {isExpanding && lastRun && (
          <div className="mt-4 pt-4 border-t border-primary/10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-in fade-in slide-in-from-top-2 duration-300">
            {/* Stats existentes... */}
            {/* Matriz de Qualidade */}
            {metrics.length > 0 && (
              <div className="col-span-full mt-4 space-y-3 p-3 bg-background/50 rounded-lg border border-primary/10">
                <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                  <TrendingUp className="size-3" /> Matriz de Qualidade (Histórico Recente)
                </p>
                <div className="flex items-end gap-2 h-20 px-2 pt-2">
                  {metrics.slice().reverse().map((m, i) => (
                    <div key={m.id} className="group relative flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <div 
                        className={cn(
                          "w-full rounded-t-sm transition-all duration-500 group-hover:opacity-80",
                          m.quality_score > 80 ? "bg-emerald-500" : m.quality_score > 60 ? "bg-amber-500" : "bg-rose-500"
                        )}
                        style={{ height: `${m.quality_score}%` }}
                      />
                      <span className="text-[8px] font-mono opacity-50">{m.quality_score}%</span>
                      {/* Tooltip simplificado */}
                      <div className="absolute bottom-full mb-1 hidden group-hover:block bg-slate-900 text-white text-[8px] p-1 rounded whitespace-nowrap z-10">
                        Nicho: {m.niche} | Ruído: {Math.round(m.noise_ratio * 100)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
             <div className="space-y-1">
               <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                 <ShieldCheck className="size-3" /> Cobertura Semântica
               </p>
               <div className="flex items-baseline gap-2">
                 <p className="text-sm font-bold">{lastRun.signals_captured} Sinais Aceitos</p>
                 {lastRun.quality_score && (
                   <Badge variant="outline" className={cn(
                     "text-[9px] py-0 h-4",
                     lastRun.quality_score > 70 ? "text-emerald-500 border-emerald-500/20" : "text-amber-500 border-amber-500/20"
                   )}>
                     Q: {lastRun.quality_score}%
                   </Badge>
                 )}
               </div>
               <p className="text-[10px] text-muted-foreground">{lastRun.signals_blocked} Bloqueados / {lastRun.signals_deduplicated} Duplicados</p>
             </div>
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <Clock className="size-3" /> Performance
              </p>
              <p className="text-sm font-bold">{lastRun.duration_ms ? (lastRun.duration_ms / 1000).toFixed(1) : '0'}s de Processamento</p>
              <p className="text-[10px] text-muted-foreground">Otimizado para quotas</p>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <Globe className="size-3" /> Fontes Consultadas
              </p>
              <div className="flex flex-wrap gap-1">
                {lastRun.sources_attempted?.map((s: string) => (
                  <Badge key={s} variant="secondary" className="text-[9px] uppercase">{s.replace('_', ' ')}</Badge>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <AlertCircle className="size-3" /> Saúde do Motor
              </p>
               <p className={cn("text-sm font-bold", 
                 lastRun.status === 'failed' ? "text-rose-500" :
                 lastRun.failures?.length > 0 ? "text-amber-500" : 
                 "text-emerald-500"
               )}>
                 {lastRun.status === 'failed' ? "Falha Crítica" :
                  lastRun.failures?.length > 0 ? `${lastRun.failures.length} Falhas Parciais` : 
                  "100% Operacional"}
              </p>
               {lastRun.failures?.length > 0 ? (
                 <p className="text-[9px] text-amber-500/80 leading-tight">
                   {lastRun.failures[0].source}: {lastRun.failures[0].error.substring(0, 40)}...
                 </p>
               ) : (
                 <p className="text-[9px] text-emerald-500/80">Monitoramento saudável</p>
               )}
            </div>

             {/* Histórico e Quotas */}
             <div className="col-span-full grid gap-4 lg:grid-cols-2 mt-2">
               {/* Histórico de Execuções */}
               <div className="space-y-3 p-3 bg-background/50 rounded-lg border border-primary/10">
                 <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                   <Activity className="size-3" /> Histórico de Execuções
                 </p>
                 <div className="space-y-2">
                   {history.map(run => (
                     <div key={run.id} className="flex items-center justify-between text-[10px] p-1.5 rounded bg-background/30 border border-primary/5">
                       <div className="flex items-center gap-2">
                         <div className={cn("w-1.5 h-1.5 rounded-full", 
                           run.status === 'completed' ? "bg-emerald-500" : 
                           run.status === 'partial_failure' ? "bg-amber-500" : "bg-rose-500"
                         )} />
                         <span className="opacity-70 font-mono">{new Date(run.started_at).toLocaleDateString()}</span>
                       </div>
                       <div className="flex items-center gap-3">
                         <span className="font-medium">{run.signals_captured} sinais</span>
                         <span className="opacity-50">{(run.duration_ms / 1000).toFixed(1)}s</span>
                         <Badge variant="outline" className="text-[8px] h-3 px-1">{run.quality_score}%</Badge>
                       </div>
                     </div>
                   ))}
                 </div>
               </div>
 
               {/* Seção de Quotas */}
               <div className="space-y-3 p-3 bg-background/50 rounded-lg border border-primary/10">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                  <BarChart3 className="size-3" /> Status Operacional das Fontes (Quotas/Dia)
                </p>
                <span className="text-[9px] text-muted-foreground italic">Reset automático em 24h</span>
              </div>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(quotas).map(([source, q]: [string, any]) => {
                  const percentage = (q.remaining / q.limit) * 100;
                  const isAtRisk = percentage < 10;
                  const inCooldown = q.cooldownUntil && new Date(q.cooldownUntil) > new Date();
                  
                  return (
                    <div key={source} className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                         <div className="flex items-center gap-2">
                           <input 
                             type="checkbox" 
                             checked={q.is_active !== false} 
                             onChange={() => handleToggleSource(source, q.is_active !== false)}
                             className="size-3 accent-primary cursor-pointer"
                           />
                           <span className="font-bold uppercase opacity-80">{source.replace('_', ' ')}</span>
                         </div>
                         <span className={cn(
                           "font-mono",
                           inCooldown ? "text-rose-500" : isAtRisk ? "text-amber-500" : "text-emerald-500"
                         )}>
                           {inCooldown ? "COOLDOWN" : `${q.remaining}/${q.limit}`}
                         </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div 
                          className={cn(
                            "h-full transition-all duration-500",
                            inCooldown ? "bg-rose-500" : isAtRisk ? "bg-amber-500" : "bg-emerald-500"
                          )} 
                          style={{ width: `${inCooldown ? 100 : percentage}%` }} 
                        />
                      </div>
                      {inCooldown && (
                        <p className="text-[8px] text-rose-500 flex items-center gap-1 animate-pulse">
                          <Clock className="size-2" /> Libera em {new Date(q.cooldownUntil).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  );
                })}
               </div>
             </div>
           </div>
         </div>
       )}
     </CardContent>
   </Card>
 );
 }
