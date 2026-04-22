import { Card } from "@/components/ui/card";
import { CheckCircle2, AlertTriangle, Loader2, Webhook } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useInfraStatus } from "@/lib/agenda-api";

export function MakeStatusCard() {
  // Compartilha cache com MakeHealthLED — uma única requisição,
  // refetch a cada 30s e ao focar a aba (ver useInfraStatus).
  const { data, isLoading } = useInfraStatus();
  const make = data?.make ?? null;

  const isOperational = make?.last_status === "success";
  const isError = make?.last_status === "error";

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
          {isLoading ? (
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          ) : isOperational ? (
            <CheckCircle2 className="size-7 text-emerald-600" />
          ) : isError ? (
            <AlertTriangle className="size-7 text-destructive" />
          ) : (
            <Webhook className="size-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Make.com
            </h3>
            {isOperational && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Operacional
              </span>
            )}
          </div>
          <div className="mt-1 text-base font-semibold">
            {isLoading
              ? "Verificando…"
              : isOperational
                ? "Sistema Operacional"
                : isError
                  ? "Erro no último callback"
                  : make?.connected
                    ? "Conectado"
                    : "Aguardando primeiro callback"}
          </div>
          {make?.last_callback_at && (
            <div className="mt-0.5 text-xs text-muted-foreground">
              Último callback{" "}
              {formatDistanceToNow(new Date(make.last_callback_at), {
                addSuffix: true,
                locale: ptBR,
              })}
            </div>
          )}
          {isError && make?.last_error && (
            <div className="mt-2 truncate rounded-md bg-destructive/10 px-2 py-1 font-mono text-[11px] text-destructive">
              {make.last_error}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
