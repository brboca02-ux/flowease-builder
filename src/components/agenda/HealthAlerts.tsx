import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertTriangle, AlertCircle, ExternalLink } from "lucide-react";
import { Link } from "@tanstack/react-router";

interface InfraStatus {
  cron: { active: boolean; schedule: string | null; job_name: string | null };
  make: {
    connected: boolean;
    last_callback_at: string | null;
    last_callback_age_hours: number | null;
  };
}

interface Alert {
  level: "error" | "warning";
  title: string;
  description: string;
  fix: React.ReactNode;
}

const STALE_CALLBACK_HOURS = 24;

export function HealthAlerts() {
  const [infra, setInfra] = useState<InfraStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchInfra = () => {
      fetch("/api/public/hooks/infra-status")
        .then((r) => r.json())
        .then((d: InfraStatus) => {
          if (!cancelled) setInfra(d);
        })
        .catch(() => {});
    };
    fetchInfra();
    const id = setInterval(fetchInfra, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (!infra) return null;

  const alerts: Alert[] = [];

  // 1. Cron não agendado
  if (!infra.cron.active) {
    alerts.push({
      level: "error",
      title: "Cron Auto-Pilot não está agendado",
      description:
        "Sem o agendamento, o sistema não dispara automaticamente. Nenhum post será gerado nem publicado sem intervenção manual.",
      fix: (
        <span>
          Vá em{" "}
          <Link to="/agenda/setup-make" className="font-semibold underline underline-offset-2">
            Configurar Make
          </Link>{" "}
          e siga o passo 5 (agendamento do cron). Ou use o botão{" "}
          <strong>Testar Auto-Pilot</strong> abaixo para disparar manualmente.
        </span>
      ),
    });
  }

  // 2. Make.com nunca conectou
  if (!infra.make.connected) {
    alerts.push({
      level: "warning",
      title: "Make.com nunca enviou callback",
      description:
        "O cenário no Make.com ainda não foi configurado ou nunca disparou. Sem o callback, posts publicados não atualizam status no app.",
      fix: (
        <span>
          Configure o cenário em{" "}
          <Link to="/agenda/setup-make" className="font-semibold underline underline-offset-2">
            Configurar Make.com
          </Link>{" "}
          (passos 1 a 4) e use <strong>Testar Auto-Pilot</strong> para validar a ponta a ponta.
        </span>
      ),
    });
  } else if (
    infra.make.last_callback_age_hours != null &&
    infra.make.last_callback_age_hours > STALE_CALLBACK_HOURS
  ) {
    const hours = Math.round(infra.make.last_callback_age_hours);
    alerts.push({
      level: "warning",
      title: `Sem callback do Make há ${hours}h`,
      description:
        "O Make.com não envia callback há mais de 24h. Pode indicar cenário pausado, webhook quebrado ou ausência de posts agendados.",
      fix: (
        <span>
          1) Verifique no Make.com se o cenário está ativo (botão On).{" "}
          2) Confirme em{" "}
          <Link to="/agenda/health" className="font-semibold underline underline-offset-2">
            Dashboard
          </Link>{" "}
          se houve trigger recente. 3) Cheque se há posts em status <code>scheduled</code>.
        </span>
      ),
    });
  }

  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2 md:col-span-2 lg:col-span-4">
      {alerts.map((a, i) => (
        <Card
          key={i}
          className={`border-l-4 p-4 ${
            a.level === "error"
              ? "border-l-destructive bg-destructive/5"
              : "border-l-yellow-500 bg-yellow-500/5"
          }`}
        >
          <div className="flex items-start gap-3">
            {a.level === "error" ? (
              <AlertCircle className="size-5 shrink-0 text-destructive" />
            ) : (
              <AlertTriangle className="size-5 shrink-0 text-yellow-600" />
            )}
            <div className="flex-1 space-y-2">
              <div>
                <h3 className="font-bold text-sm">{a.title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.description}</p>
              </div>
              <div className="rounded-md bg-background/60 p-2 text-xs">
                <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                  Como corrigir:
                </span>{" "}
                {a.fix}
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/agenda/setup-make">
                  Abrir guia <ExternalLink className="ml-1 size-3" />
                </Link>
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
