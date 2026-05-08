import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TrendingUp, Clock, DollarSign, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CockpitMetrics } from "@/lib/cockpit-metrics";

interface RoiSummaryCardProps {
  metrics: CockpitMetrics;
}

export function RoiSummaryCard({ metrics }: RoiSummaryCardProps) {
  const [view, setView] = useState<"executive" | "operational">("executive");

  return (
    <Card className="col-span-full bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
        <CardTitle className="text-xl font-bold">Impacto do FlowEase</CardTitle>
        <div className="flex bg-muted p-1 rounded-md">
          <Button
            variant={view === "executive" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setView("executive")}
            className="h-8 text-xs"
          >
            <DollarSign className="w-3 h-3 mr-1" />
            Executivo
          </Button>
          <Button
            variant={view === "operational" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setView("operational")}
            className="h-8 text-xs"
          >
            <Clock className="w-3 h-3 mr-1" />
            Operacional
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground flex items-center">
              {view === "executive" ? "Economia Estimada" : "Tempo Economizado"}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="w-3 h-3 ml-1 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-xs">Cálculo baseado em tempo médio de criação manual vs automação FlowEase.</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight">
                {view === "executive" 
                  ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(metrics.estimatedSavings)
                  : `${metrics.hoursSaved} horas`}
              </span>
              <span className="text-xs font-medium text-green-600 flex items-center">
                <TrendingUp className="w-3 h-3 mr-0.5" />
                +{metrics.efficiencyGain}%
              </span>
            </div>
          </div>
          
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Automações Ativas</p>
            <div className="text-2xl font-semibold">{metrics.automationsExecuted}</div>
            <p className="text-xs text-muted-foreground">Execuções este mês</p>
          </div>

          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Produção Criativa</p>
            <div className="text-2xl font-semibold">{metrics.postsCreated} posts</div>
            <p className="text-xs text-muted-foreground">Agendados e publicados</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}