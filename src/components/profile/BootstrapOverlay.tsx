import { useAuth } from "@/lib/auth";
import { Loader2, AlertCircle, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";

export function BootstrapOverlay({ children }: { children: React.ReactNode }) {
  const { bootstrapStage, bootstrapError, retryBootstrap } = useAuth();
  const [showLongWaitMessage, setShowLongWaitMessage] = useState(false);

  useEffect(() => {
    let timer: any;
    if (bootstrapStage === "creating_profile") {
      timer = setTimeout(() => setShowLongWaitMessage(true), 5000);
    } else {
      setShowLongWaitMessage(false);
    }
    return () => clearTimeout(timer);
  }, [bootstrapStage]);

  if (bootstrapStage === "ready" || bootstrapStage === "authenticating") {
    return <>{children}</>;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-sm px-4">
        <div className="rounded-2xl border border-border bg-card p-8 shadow-xl">
          {bootstrapStage === "creating_profile" && (
            <div className="flex flex-col items-center text-center space-y-4">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <div className="space-y-1">
                <h3 className="text-lg font-bold">Preparando seu ambiente</h3>
                <p className="text-sm text-muted-foreground">
                  Garantindo que tudo esteja pronto para você.
                </p>
              </div>
              {showLongWaitMessage && (
                <p className="text-xs text-amber-600 animate-pulse">
                  Isso está demorando um pouco mais que o esperado...
                </p>
              )}
            </div>
          )}

          {bootstrapStage === "failed" && (
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="rounded-full bg-destructive/10 p-3">
                <AlertCircle className="h-8 w-8 text-destructive" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold">Ops! Algo deu errado</h3>
                <p className="text-sm text-muted-foreground">
                  Não conseguimos preparar seu perfil técnico.
                </p>
                {bootstrapError && (
                  <div className="mt-2 rounded-md bg-muted p-2 text-[10px] font-mono text-muted-foreground break-all">
                    {bootstrapError}
                  </div>
                )}
              </div>
              <Button 
                onClick={() => retryBootstrap()} 
                className="w-full gap-2"
                variant="default"
              >
                <RefreshCcw className="h-4 w-4" />
                Tentar novamente
              </Button>
              <Button 
                onClick={() => window.location.reload()} 
                variant="ghost" 
                size="sm"
                className="text-xs text-muted-foreground"
              >
                Recarregar página
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}