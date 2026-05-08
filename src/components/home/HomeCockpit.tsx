import { RoiSummaryCard } from "./RoiSummaryCard";
import { HomeNextActions } from "./HomeNextActions";
import { HomeAgendaSummary } from "./HomeAgendaSummary";
import { HomeAutomationSummary } from "./HomeAutomationSummary";
import { MOCK_METRICS } from "@/lib/cockpit-metrics";
import { Sparkles } from "lucide-react";

export function HomeCockpit() {
  return (
    <div className="flex-1 overflow-auto bg-background p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header/Welcome */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="h-5 w-5" />
            <span className="text-sm font-semibold uppercase tracking-wider">Cockpit Executivo</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Bem-vindo ao FlowEase</h1>
          <p className="text-muted-foreground max-w-2xl">
            Sua central inteligente para criação, agendamento e automação de conteúdo. 
            Gerencie sua estratégia digital com eficiência e dados reais de impacto.
          </p>
        </div>

        {/* Impact Row */}
        <RoiSummaryCard metrics={MOCK_METRICS} />

        {/* Main Actions */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">O que você deseja fazer hoje?</h2>
          <HomeNextActions />
        </div>

        {/* Bottom Grid */}
        <div className="grid gap-6 md:grid-cols-2">
          <HomeAgendaSummary />
          <HomeAutomationSummary />
        </div>

        {/* Footer/Tips */}
        <div className="rounded-lg border bg-muted/50 p-4 text-center">
          <p className="text-xs text-muted-foreground">
            Dica: Use a <strong>Geração Semanal</strong> para criar uma estratégia completa de 7 dias em menos de 2 minutos.
          </p>
        </div>
      </div>
    </div>
  );
}