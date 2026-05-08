import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Zap, CheckCircle2, AlertCircle } from "lucide-react";

export function HomeAutomationSummary() {
  const integrations = [
    { name: "Make.com", status: "online", lastRun: "há 5 min" },
    { name: "Buffer", status: "online", lastRun: "há 2 horas" },
    { name: "Instagram", status: "error", lastRun: "falhou" },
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
          {integrations.map((item, i) => (
            <div key={i} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {item.status === 'online' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-destructive" />
                )}
                <span className="text-sm font-medium">{item.name}</span>
              </div>
              <span className="text-[10px] text-muted-foreground">{item.lastRun}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}