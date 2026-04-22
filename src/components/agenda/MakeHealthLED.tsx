import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface InfraStatus {
  make?: { last_status?: string | null; connected?: boolean };
}

type LEDState = "gray" | "yellow" | "green";

interface Props {
  hasWebhookUrl: boolean;
}

export function MakeHealthLED({ hasWebhookUrl }: Props) {
  const [state, setState] = useState<LEDState>("gray");

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const r = await fetch("/api/public/hooks/infra-status");
        const d: InfraStatus = await r.json();
        if (cancelled) return;
        if (d.make?.last_status === "success") {
          setState("green");
        } else if (hasWebhookUrl) {
          setState("yellow");
        } else {
          setState("gray");
        }
      } catch {
        // noop
      }
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [hasWebhookUrl]);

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
