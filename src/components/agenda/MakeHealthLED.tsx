import { cn } from "@/lib/utils";
import { useInfraStatus } from "@/lib/agenda-api";

type LEDState = "gray" | "yellow" | "green";

interface Props {
  hasWebhookUrl: boolean;
}

export function MakeHealthLED({ hasWebhookUrl }: Props) {
  // Compartilha o cache de useInfraStatus com MakeStatusCard.
  const { data } = useInfraStatus();

  let state: LEDState = "gray";
  if (data?.make?.last_status === "success") {
    state = "green";
  } else if (hasWebhookUrl) {
    state = "yellow";
  }

  const config = {
    gray: {
      label: "Não configurado",
      dot: "bg-muted-foreground/40",
      ring: "ring-muted-foreground/20",
      text: "text-muted-foreground",
    },
    yellow: {
      label: "Aguardando primeiro teste",
      dot: "bg-amber-400",
      ring: "ring-amber-400/30 animate-pulse",
      text: "text-amber-700 dark:text-amber-400",
    },
    green: {
      label: "Sistema operacional",
      dot: "bg-emerald-500",
      ring: "ring-emerald-500/30",
      text: "text-emerald-700 dark:text-emerald-400",
    },
  }[state];

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-1.5 backdrop-blur">
      <span className={cn("relative grid size-3 place-items-center")}>
        <span className={cn("absolute inset-0 rounded-full ring-4", config.ring)} />
        <span className={cn("size-2 rounded-full", config.dot)} />
      </span>
      <span className={cn("text-xs font-bold uppercase tracking-wider", config.text)}>
        {config.label}
      </span>
    </div>
  );
}
