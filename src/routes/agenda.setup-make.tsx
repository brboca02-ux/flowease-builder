import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Copy, Check, ExternalLink, Webhook, Send, Calendar, Code2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/agenda/setup-make")({
  head: () => ({
    meta: [
      { title: "Configurar Make.com — Agenda Instagram" },
      {
        name: "description",
        content: "Guia passo a passo para integrar Make.com com webhook + HMAC SHA-256.",
      },
    ],
  }),
  component: SetupMakePage,
});

const PROJECT_BASE = "https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app";
const CALLBACK_URL = `${PROJECT_BASE}/api/public/hooks/make-callback`;
const TICK_URL = `${PROJECT_BASE}/api/public/hooks/auto-pilot-tick`;

function CopyableCode({ children, label }: { children: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(children);
    setCopied(true);
    toast.success(label ? `${label} copiado!` : "Copiado!");
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="group relative">
      <pre className="overflow-x-auto rounded-md border border-border bg-muted/50 p-3 pr-12 font-mono text-xs">
        <code>{children}</code>
      </pre>
      <Button
        size="sm"
        variant="ghost"
        onClick={handleCopy}
        className="absolute right-1 top-1 h-7 w-7 p-0"
      >
        {copied ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
      </Button>
    </div>
  );
}

function Step({
  num,
  title,
  icon: Icon,
  children,
}: {
  num: number;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-3">
        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
          {num}
        </div>
        <Icon className="size-5 text-muted-foreground" />
        <h3 className="font-bold">{title}</h3>
      </div>
      <div className="ml-11 space-y-3 text-sm">{children}</div>
    </Card>
  );
}

function SetupMakePage() {
  const cronSql = `SELECT cron.schedule(
  'auto-pilot-tick-hourly',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := '${TICK_URL}',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);`;

  const hmacJs = `// No módulo HTTP do Make, em "Headers" → adicione:
// Name:  x-make-signature
// Value: {{ sha256(toString(2.body), env.MAKE_WEBHOOK_SECRET) }}

// O Make calcula HMAC-SHA256 do body com o secret e envia no header.`;

  const samplePayload = `{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "status": "posted",
  "instagram_url": "https://instagram.com/p/ABC123"
}`;

  const errorPayload = `{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "status": "error",
  "error": "Mídia rejeitada pelo Instagram (formato inválido)"
}`;

  return (
    <div className="mx-auto h-full max-w-4xl overflow-auto p-4">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">Configurar Make.com</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Siga os 5 passos abaixo para conectar Make.com ao auto-pilot. Tempo estimado:{" "}
          <strong>15 minutos</strong>.
        </p>
      </div>

      <div className="mb-4 rounded-md border border-blue-500/30 bg-blue-500/5 p-3 text-xs">
        <strong>Pré-requisito:</strong> Conta no{" "}
        <a
          href="https://www.make.com"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          Make.com <ExternalLink className="inline size-3" />
        </a>{" "}
        (plano free serve) e o secret <code>MAKE_WEBHOOK_SECRET</code> já configurado no app
        (✓ pronto).
      </div>

      <div className="space-y-4">
        <Step num={1} title="Crie um cenário com Webhook trigger" icon={Webhook}>
          <p>
            No Make.com, clique em <strong>Create a new scenario</strong> e adicione o módulo{" "}
            <Badge variant="outline">Webhooks → Custom webhook</Badge>.
          </p>
          <p>
            Clique em <strong>Add</strong>, dê um nome (ex: <code>autopilot-trigger</code>) e
            copie a URL gerada. Você vai precisar dela no passo 2.
          </p>
          <div className="rounded-md bg-yellow-500/10 p-2 text-xs">
            ⚠️ Mantenha essa URL secreta. Ela será chamada pelo seu app sempre que precisar
            publicar algo.
          </div>
        </Step>

        <Step num={2} title="Configure publicação no Instagram" icon={Send}>
          <p>
            Adicione um módulo do Instagram (ou qualquer outro destino) e use os dados do payload
            recebido. O app envia este formato:
          </p>
          <CopyableCode label="Exemplo de payload">{`{
  "post_id": "uuid",
  "user_id": "uuid",
  "caption": "texto do post",
  "media_url": "https://...",
  "media_type": "image" | "video",
  "hashtags": ["tag1", "tag2"],
  "scheduled_at": "2026-04-22T18:00:00Z"
}`}</CopyableCode>
          <p className="text-xs text-muted-foreground">
            Use <code>{`{{1.caption}}`}</code>, <code>{`{{1.media_url}}`}</code> etc. nos
            campos do módulo Instagram.
          </p>
        </Step>

        <Step num={3} title="Adicione HTTP module para o callback" icon={Code2}>
          <p>
            Após o módulo do Instagram, adicione <Badge variant="outline">HTTP → Make a request</Badge>{" "}
            com:
          </p>
          <Tabs defaultValue="success">
            <TabsList className="h-8">
              <TabsTrigger value="success" className="text-xs">
                Sucesso
              </TabsTrigger>
              <TabsTrigger value="error" className="text-xs">
                Erro
              </TabsTrigger>
            </TabsList>
            <TabsContent value="success" className="space-y-2">
              <div className="text-xs">
                <strong>URL:</strong>
              </div>
              <CopyableCode label="URL do callback">{CALLBACK_URL}</CopyableCode>
              <div className="text-xs">
                <strong>Method:</strong> POST · <strong>Body type:</strong> Raw · <strong>Content type:</strong> JSON
              </div>
              <div className="text-xs">
                <strong>Body:</strong>
              </div>
              <CopyableCode label="Body de sucesso">{samplePayload}</CopyableCode>
            </TabsContent>
            <TabsContent value="error" className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Use uma rota de tratamento de erro (botão direito → Add error handler) com este
                body:
              </p>
              <CopyableCode label="Body de erro">{errorPayload}</CopyableCode>
            </TabsContent>
          </Tabs>
        </Step>

        <Step num={4} title="Configure o header HMAC SHA-256" icon={Code2}>
          <p>
            <strong>Crítico:</strong> o callback exige um header de assinatura. Sem isso, o app
            rejeita o request com 401.
          </p>
          <p>
            Em <strong>Headers</strong> do módulo HTTP, adicione:
          </p>
          <div className="rounded-md border border-border bg-muted/50 p-3 text-xs">
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <div className="font-bold">Name:</div>
              <code>x-make-signature</code>
              <div className="font-bold">Value:</div>
              <code className="break-all">
                {`{{ sha256(toString(3.body), env.MAKE_WEBHOOK_SECRET) }}`}
              </code>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            <strong>Nota:</strong> substitua <code>3.body</code> pelo número do seu módulo HTTP.
            O <code>env.MAKE_WEBHOOK_SECRET</code> deve ser cadastrado em{" "}
            <strong>Make.com → Profile → Variables</strong> com o mesmo valor que está no app.
          </p>
          <CopyableCode label="Helper">{hmacJs}</CopyableCode>
          <div className="rounded-md bg-emerald-500/10 p-2 text-xs">
            ✅ <strong>Validação:</strong> use o botão "Testar Auto-Pilot" em{" "}
            <strong>Saúde</strong>. Se aparecer 🟢 verde, está tudo funcionando.
          </div>
        </Step>

        <Step num={5} title="Cron já agendado (✓ feito automaticamente)" icon={Calendar}>
          <p>
            O agendamento <code>auto-pilot-tick-hourly</code> já foi criado pela migration. Roda
            todo hora cheia e dispara o tick.
          </p>
          <details>
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground">
              Ver SQL gerado (caso precise recriar)
            </summary>
            <CopyableCode label="SQL do cron">{cronSql}</CopyableCode>
          </details>
          <div className="rounded-md bg-emerald-500/10 p-2 text-xs">
            ✅ Status atual: <strong>ativo</strong>. Veja em <strong>Saúde</strong>.
          </div>
        </Step>

        <Card className="border-l-4 border-l-primary p-4">
          <h3 className="font-bold">Próximo passo</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Volte para <strong>Saúde</strong> e clique em <strong>"Testar Auto-Pilot"</strong>.
            Em até 2 minutos, o card "Make.com" deve virar verde 🟢.
          </p>
        </Card>
      </div>
    </div>
  );
}
