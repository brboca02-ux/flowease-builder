import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Calendar, Settings, Sparkles } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

export function HomeNextActions() {
  const navigate = useNavigate();

  const actions = [
    {
      title: "Criar Conteúdo",
      description: "Gerar novo post com IA ou manual",
      icon: Plus,
      onClick: () => navigate({ to: "/agenda", search: { mode: "create" } }),
    },
    {
      title: "Ver Agenda",
      description: "Gerenciar calendário de publicações",
      icon: Calendar,
      onClick: () => navigate({ to: "/agenda" }),
    },
    {
      title: "Automações",
      description: "Configurar integrações e fluxos",
      icon: Settings,
      onClick: () => navigate({ to: "/agenda/ops" }),
    },
    {
      title: "Acelera IA",
      description: "Estratégia completa de conteúdos",
      icon: Sparkles,
      onClick: () => navigate({ to: "/agenda/acelera-ia" }),
    },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {actions.map((action, i) => (
        <Card key={i} className="hover:bg-accent/50 transition-colors cursor-pointer group" onClick={action.onClick}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{action.title}</CardTitle>
            <action.icon className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">{action.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}