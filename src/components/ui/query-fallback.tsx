import { AlertTriangle, RefreshCw, Search } from "lucide-react";
import { Button } from "./button";
import { Card } from "./card";
import { cn } from "@/lib/utils";

interface QueryFallbackProps {
  type: "not_found" | "error" | "empty";
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

/**
 * Componente padronizado para estados de erro/vazio em consultas ao banco.
 * UX Amigável sugerida na Etapa 5.
 */
export function QueryFallback({
  type,
  title,
  message,
  onRetry,
  className
}: QueryFallbackProps) {
  const config = {
    not_found: {
      icon: Search,
      title: title || "Item não encontrado",
      message: message || "O registro que você está procurando não existe ou foi removido.",
      color: "text-amber-500",
      bgColor: "bg-amber-500/10"
    },
    error: {
      icon: AlertTriangle,
      title: title || "Erro ao carregar dados",
      message: message || "Não foi possível carregar as informações. Tente novamente em instantes.",
      color: "text-destructive",
      bgColor: "bg-destructive/10"
    },
    empty: {
      icon: Search,
      title: title || "Nenhum dado encontrado",
      message: message || "Não há registros disponíveis no momento.",
      color: "text-muted-foreground",
      bgColor: "bg-muted/10"
    }
  }[type];

  const Icon = config.icon;

  return (
    <Card className={cn("flex flex-col items-center justify-center p-8 text-center border-dashed", className)}>
      <div className={cn("mb-4 rounded-full p-3", config.bgColor)}>
        <Icon className={cn("size-6", config.color)} />
      </div>
      <h3 className="mb-2 font-bold text-lg">{config.title}</h3>
      <p className="mb-6 max-w-xs text-sm text-muted-foreground">
        {config.message}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="gap-2">
          <RefreshCw className="size-3.5" />
          Tentar novamente
        </Button>
      )}
    </Card>
  );
}