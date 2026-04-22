import { cn } from "@/lib/utils";
import { useInfraStatus } from "@/lib/agenda-api";

type LEDState = "gray" | "yellow" | "green";

interface Props {
  hasWebhookUrl: boolean;
}

const STATE_CONFIG: Record<LEDState, { dot: string; ring: string; text: string }> = {
  gray: {
    dot: "bg-muted-foreground/40",
    ring: "ring-muted-foreground/20",
    text: "text-muted-foreground",
  },
  yellow: {
    dot: "bg-amber-400",
    ring: "ring-amber-400/30 animate-pulse",
    text: "text-amber-700 dark:text-amber-400",
  },
  green: {
    dot: "bg-emerald-500",
    ring: "ring-emerald-500/30",
    text: "text-emerald-700 dark:text-emerald-400",
  },
};

function Led({ state, label }: { state: LEDState; label: string }) {
  const c = STATE_CONFIG[state];
  return (
    <div className="inline-flex items-center gap-1.5">
      <span className="relative grid size-2.5 place-items-center">
        <span className={cn("absolute inset-0 rounded-full ring-4", c.ring)} />
        <span className={cn("size-1.5 rounded-full", c.dot)} />
      </span>
      <span className={cn("text-[10px] font-bold uppercase tracking-wider", c.text)}>
        {label}
      </span>
    </div>
  );
}

export function MakeHealthLED({ hasWebhookUrl }: Props) {
  // Compartilha cache de useInfraStatus com MakeStatusCard.
  const { data } = useInfraStatus();

  // Postagem
  let postState: LEDState = "gray";
  if (data?.make?.last_status === "success") postState = "green";
  else if (hasWebhookUrl) postState = "yellow";

  // Captura (cérebro de inteligência)
  const captureConnected = data?.capture?.connected ?? false;
  const captureState: LEDState = captureConnected ? "green" : "gray";

  return (
    <div className="inline-flex items-center gap-3 rounded-full border border-border bg-background/60 px-3 py-1.5 backdrop-blur">
      <Led state={postState} label="Postagem" />
      <span className="h-3 w-px bg-border" />
      <Led state={captureState} label="Captura" />
    </div>
  );
}
