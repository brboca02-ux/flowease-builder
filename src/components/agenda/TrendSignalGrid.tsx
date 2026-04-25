import { useTrendingTermSignals } from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, RefreshCw, BarChart3, Users, Globe, Flame } from "lucide-react";
import { cn } from "@/lib/utils";

export function TrendSignalGrid() {
  const { data: signals, isLoading, refetch } = useTrendingTermSignals();

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => (
          <Card key={i} className="h-32 animate-pulse bg-muted/50" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-5 text-indigo-500" />
          <h3 className="text-sm font-bold uppercase tracking-wider">Sinais de Hype (Real-time)</h3>
        </div>
        <button 
          onClick={() => void refetch()}
          className="text-[10px] font-bold uppercase text-muted-foreground hover:text-primary flex items-center gap-1"
        >
          <RefreshCw className="size-3" /> Atualizar
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {signals?.map((signal, idx) => (
          <Card key={idx} className="p-3 border-indigo-500/10 hover:border-indigo-500/30 transition-all group relative overflow-hidden">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Badge className={cn(
                  "text-[9px] font-black uppercase",
                  signal.prioridade === "urgente" ? "bg-rose-500" : 
                  signal.prioridade === "alta" ? "bg-orange-500" : "bg-slate-500"
                )}>
                  {signal.score} pts
                </Badge>
                <div className="flex gap-1">
                  {signal.fontes.includes("trends") && <Globe className="size-3 text-blue-500" />}
                  {signal.fontes.includes("news") && <TrendingUp className="size-3 text-emerald-500" />}
                  {signal.fontes.includes("social") && <Users className="size-3 text-pink-500" />}
                </div>
              </div>
              
              <p className="text-xs font-bold leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                {signal.termo}
              </p>

              <div className="mt-auto pt-2 flex items-center justify-between">
                <span className="text-[9px] text-muted-foreground font-medium uppercase">{signal.prioridade}</span>
                {signal.score > 80 && <Flame className="size-3 text-orange-500 animate-bounce" />}
              </div>
            </div>
            
            <div className="absolute bottom-0 left-0 h-0.5 bg-indigo-500/20 w-full">
              <div 
                className="h-full bg-indigo-500 transition-all duration-1000" 
                style={{ width: `${signal.score}%` }} 
              />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
