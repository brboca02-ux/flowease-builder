import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  RefreshCw, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  ShieldCheck,
  Zap,
  ChevronDown,
  ChevronUp,
  Globe
} from "lucide-react";
import { TrendAutomationService } from "@/services/trends/TrendAutomationService";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useContentProfile } from "@/lib/agenda-api";

export function TrendAutomationStatus() {
  const [lastRun, setLastRun] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [isExpanding, setIsExpanding] = useState(false);
  const { data: profile } = useContentProfile();

  const fetchStatus = async () => {
    const { data } = await TrendAutomationService.getLastRun();
    setLastRun(data);
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleRunManual = async () => {
    setLoading(true);
    toast.promise(TrendAutomationService.runWeeklyCapture(profile || undefined), {
      loading: "Iniciando captura de tendências...",
      success: (stats) => {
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

  const nextCapture = lastRun?.started_at 
    ? new Date(new Date(lastRun.started_at).getTime() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString()
    : "Agendado p/ breve";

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
                <Badge variant="outline" className={cn("text-[10px] font-bold", statusColor(lastRun?.status))}>
                  {lastRun?.status === 'running' ? 'EXECUTANDO' : 'ATIVO'}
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
            <Button 
              size="sm" 
              variant="outline" 
              className="h-8 gap-2 bg-background" 
              onClick={handleRunManual}
              disabled={loading || lastRun?.status === 'running'}
            >
              <RefreshCw className={cn("size-3", loading && "animate-spin")} />
              Forçar Agora
            </Button>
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

        {isExpanding && lastRun && (
          <div className="mt-4 pt-4 border-t border-primary/10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="size-3" /> Cobertura Semântica
              </p>
              <p className="text-sm font-bold">{lastRun.signals_captured} Sinais Aceitos</p>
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
              <p className={cn("text-sm font-bold", lastRun.failures?.length > 0 ? "text-amber-500" : "text-emerald-500")}>
                {lastRun.failures?.length > 0 ? `${lastRun.failures.length} Falhas Parciais` : "100% Operacional"}
              </p>
              {lastRun.failures?.length > 0 && (
                <p className="text-[9px] text-muted-foreground leading-tight">
                  {lastRun.failures[0].source}: {lastRun.failures[0].error}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
