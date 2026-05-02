import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { Loader2, AlertCircle, RefreshCcw, ShieldCheck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export function BootstrapOverlay({ children }: { children: React.ReactNode }) {
  const { bootstrapStage, bootstrapError, retryBootstrap, authStatus } = useAuth();
  const [showLongWaitMessage, setShowLongWaitMessage] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let timer: any;
    let progressInterval: any;

    if (bootstrapStage === "creating_profile") {
      timer = setTimeout(() => setShowLongWaitMessage(true), 6000);
      progressInterval = setInterval(() => {
        setProgress(prev => (prev < 90 ? prev + (90 - prev) * 0.1 : prev));
      }, 400);
    } else {
      setShowLongWaitMessage(false);
      setProgress(0);
    }

    return () => {
      clearTimeout(timer);
      clearInterval(progressInterval);
    };
  }, [bootstrapStage]);

  const [logs, setLogs] = useState<any[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  const fetchDiagnosticLogs = async () => {
    const { data, error } = await supabase
      .from("bootstrap_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(5);
    
    if (error) {
      toast.error("Erro ao carregar diagnósticos");
    } else {
      setLogs(data || []);
      setShowLogs(true);
    }
  };

  // 1. Never show overlay if bootstrap is READY
  // 2. Never show overlay if we are still authenticating AND auth is loading (initial boot)
  if (bootstrapStage === "ready" || (bootstrapStage === "authenticating" && authStatus === "loading")) {
    return <>{children}</>;
  }

  // 3. Never show overlay on public/auth routes (allows user to see login form or reset password even if bootstrap is stuck)
  const publicRoutes = ['/login', '/cadastro', '/reset-password', '/auth/callback'];
  const isPublicRoute = publicRoutes.includes(window.location.pathname);
  if (isPublicRoute) {
    return <>{children}</>;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-md"
      >
        <motion.div 
          initial={{ scale: 0.95, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          className="w-full max-w-sm px-4"
        >
          <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
            {/* Progress Bar */}
            {bootstrapStage === "creating_profile" && (
              <div className="h-1.5 w-full bg-muted">
                <motion.div 
                  initial={{ width: "0%" }}
                  animate={{ width: `${progress}%` }}
                  className="h-full bg-primary transition-all duration-300 ease-out"
                />
              </div>
            )}

            <div className="p-8">
              {bootstrapStage === "creating_profile" && (
                <div className="flex flex-col items-center text-center space-y-6">
                  <div className="relative">
                    <Loader2 className="h-12 w-12 animate-spin text-primary opacity-20" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <ShieldCheck className="h-6 w-6 text-primary animate-pulse" />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <h3 className="text-xl font-bold tracking-tight">Configurando seu Acesso</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Estamos blindando seu ambiente e garantindo que seu perfil técnico esteja 100% pronto.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 rounded-full bg-primary/5 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    <Zap className="h-3 w-3" />
                    Segurança Máxima Ativa
                  </div>

                  {showLongWaitMessage && (
                    <motion.p 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-xs font-medium text-amber-600/80"
                    >
                      Quase lá... finalizando as últimas permissões.
                    </motion.p>
                  )}
                </div>
              )}

              {bootstrapStage === "failed" && (
                <div className="flex flex-col items-center text-center space-y-6">
                  <div className="relative">
                    <div className="absolute inset-0 animate-ping rounded-full bg-destructive/20" />
                    <div className="relative rounded-full bg-destructive/10 p-4">
                      <AlertCircle className="h-10 w-10 text-destructive" />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                     <h3 className="text-xl font-bold tracking-tight text-destructive">Falha de Autenticação</h3>
                     <p className="text-sm text-muted-foreground leading-relaxed">
                       Não conseguimos validar seu acesso no momento. Isso pode ser um erro temporário ou sua sessão expirou.
                     </p>
                    {bootstrapError && (
                      <div className="mt-4 overflow-hidden rounded-xl bg-muted/50 p-3 text-left">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground mb-1">Trace Error</p>
                        <code className="block text-[10px] font-mono text-destructive/80 break-all leading-tight">
                          {bootstrapError}
                        </code>
                      </div>
                    )}
                  </div>

                  {showLogs && logs.length > 0 && (
                    <div className="mt-4 w-full text-left space-y-2 border-t pt-4">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">Histórico de Falhas</p>
                      <div className="max-h-32 overflow-auto space-y-1 pr-1">
                        {logs.map((log) => (
                          <div key={log.id} className="text-[9px] font-mono p-1.5 rounded bg-muted/30 border border-border/50">
                            <div className="flex justify-between font-bold mb-0.5">
                              <span className="text-primary">{log.stage}</span>
                              <span className="text-muted-foreground">Attempt {log.attempt}</span>
                            </div>
                            <p className="line-clamp-2 text-destructive/70">{log.error_message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex w-full flex-col gap-2 pt-2">
                     <Button 
                       onClick={() => window.location.href = '/login'} 
                       className="w-full gap-2 py-6 text-base font-semibold shadow-lg shadow-primary/20"
                       variant="default"
                     >
                       <RefreshCcw className="h-4 w-4" />
                       Voltar ao Login
                     </Button>
                    {!showLogs && (
                      <Button 
                        onClick={fetchDiagnosticLogs} 
                        variant="outline" 
                        size="sm"
                        className="text-[10px] uppercase tracking-wider font-bold"
                      >
                        Ver Logs de Diagnóstico
                      </Button>
                    )}
                    <Button 
                      onClick={() => window.location.reload()} 
                      variant="ghost" 
                      className="text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
                    >
                      Recarregar Aplicação
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
          
          <p className="mt-6 text-center text-[10px] font-medium uppercase tracking-widest text-muted-foreground/50">
            DSV Soluções · Ambiente Blindado v1.0
          </p>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
