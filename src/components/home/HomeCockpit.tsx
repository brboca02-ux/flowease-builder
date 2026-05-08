import { HomeNextActions } from "./HomeNextActions";
import { HomeAgendaSummary } from "./HomeAgendaSummary";
import { HomeAutomationSummary } from "./HomeAutomationSummary";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, Calendar, FileText, Zap, LayoutList, ArrowRight, Plus } from "lucide-react";
import { useUpcomingQueue, useAllPostsCount, useProfile } from "@/lib/agenda-api";
import { useNavigate } from "@tanstack/react-router";

export function HomeCockpit() {
  const navigate = useNavigate();
  const { data: upcomingPosts = [] } = useUpcomingQueue(100);
  const { data: totalPostsCount = 0 } = useAllPostsCount();
  const { data: profile } = useProfile();

  const postsScheduled = upcomingPosts.length;
  const contentsCreated = totalPostsCount;
  
  // Calculando automações configuradas
  let automationsCount = 0;
  if (profile?.buffer_connected) automationsCount++;
  if (profile?.auto_pilot_enabled) automationsCount++;
  // Podemos adicionar mais se houver outros campos

  return (
    <div className="flex-1 overflow-auto bg-background p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header/Welcome */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="h-5 w-5" />
            <span className="text-sm font-semibold uppercase tracking-wider">Cockpit</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Bem-vindo ao FlowEase</h1>
          <p className="text-muted-foreground max-w-2xl">
            Crie, organize e acompanhe seus conteúdos em um só lugar.
          </p>
        </div>

        {/* Resumo do FlowEase */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <LayoutList className="h-5 w-5 text-primary" />
            Resumo do FlowEase
          </h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  Posts agendados
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{postsScheduled}</div>
                <p className="text-xs text-muted-foreground">
                  {postsScheduled === 0 ? "Nenhum post agendado" : `${postsScheduled} na fila de publicação`}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Conteúdos criados
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{contentsCreated}</div>
                <p className="text-xs text-muted-foreground">
                  {contentsCreated === 0 ? "Comece criando seu primeiro conteúdo" : "Total de conteúdos no app"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Zap className="h-4 w-4 text-primary" />
                  Automações configuradas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{automationsCount}</div>
                <p className="text-xs text-muted-foreground">
                  {automationsCount === 0 ? "Nenhuma automação configurada" : `${automationsCount} integrações ativas`}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-primary/5 border-primary/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Plus className="h-4 w-4 text-primary" />
                  Próxima ação
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-2">
                <div className="text-sm font-semibold">Criar conteúdo</div>
                <p className="text-xs text-muted-foreground">Comece agora</p>
              </CardContent>
              <CardFooter className="pt-0">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="w-full justify-between h-7 text-xs px-2"
                  onClick={() => navigate({ to: "/agenda", search: { mode: "create" } })}
                >
                  Iniciar <ArrowRight className="h-3 w-3" />
                </Button>
              </CardFooter>
            </Card>
          </div>
        </div>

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