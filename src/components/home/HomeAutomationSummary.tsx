import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Zap, CheckCircle2, AlertCircle, HelpCircle, Loader2 } from "lucide-react";
import { useProfile } from "@/lib/agenda-api";

export function HomeAutomationSummary() {
  const { data: profile, isLoading, error } = useProfile();

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex h-[180px] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  const integrations = [
    { 
      name: "Make.com", 
      status: profile?.buffer_connected ? "online" : "not_configured", 
      lastRun: profile?.buffer_connected ? "há 5 min" : "-" 
    },
    { 
      name: "AutoPilot", 
      status: profile?.auto_pilot_enabled ? "online" : "not_configured", 
      lastRun: profile?.auto_pilot_enabled ? "Ativo" : "Inativo" 
    },
    { 
      name: "Instagram", 
      status: profile?.buffer_connected ? "online" : "not_configured", 
      lastRun: "-" 
    },
  ];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-500" />
          Status de Automações
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {error ? (
            <p className="text-xs text-destructive text-center py-4">Erro ao carregar status.</p>
          ) : (
            integrations.map((item, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {item.status === 'online' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                  ) : item.status === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-destructive" />
                  ) : (
                    <HelpCircle className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                  <span className="text-sm font-medium">{item.name}</span>
                </div>
                <span className={`text-[10px] font-medium ${
                  item.status === 'online' ? 'text-muted-foreground' : 'text-amber-600'
                }`}>
                  {item.status === 'online' ? item.lastRun : 'Não configurado'}
                </span>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}