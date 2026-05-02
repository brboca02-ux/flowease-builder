import { useEffect, useRef, useState } from "react";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ShieldCheck,
  CloudUpload,
  Eye,
  EyeOff,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  Trash2,
  Copy,
  Check,
  PartyPopper,
  Activity,
  X,
  History,
  Save,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { supabase } from "@/integrations/supabase/client";
import { MakeStatusCard } from "@/components/agenda/MakeStatusCard";
import { MakeHealthLED } from "@/components/agenda/MakeHealthLED";
import { PublisherHealthCard } from "@/components/agenda/PublisherHealthCard";
import { MakeMappingTable } from "@/components/agenda/MakeMappingTable";

const STORAGE_KEY = "make_webhook_url";

interface MakeIntegration {
  id: string;
  webhook_url: string | null;
  hmac_secret: string | null;
  mapping_config: any;
  version: number;
  created_at: string;
}

interface TestResult {
  ok: boolean;
  status_code: number;
  latency_ms: number;
  response_preview: string;
  error: string | null;
}

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        toast.success(label ? `${label} copiado!` : "Copiado!");
        setTimeout(() => setCopied(false), 1500);
      }}
      className="h-8 gap-1.5"
    >
      {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
      <span className="text-xs">Copiar</span>
    </Button>
  );
}

function BlockHeader({
  num,
  icon: Icon,
  iconClass,
  title,
  subtitle,
}: {
  num: number;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <div className={cn("grid size-12 shrink-0 place-items-center rounded-2xl shadow-sm", iconClass)}>
        <Icon className="size-6" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Bloco {num}
        </div>
        <h2 className="text-lg font-bold leading-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

export function MakeIntegrationForm() {
  const queryClient = useQueryClient();
  const [webhookUrl, setWebhookUrl] = useState("");
  const [hmacSecret, setHmacSecret] = useState("");

  // Sensitive data should not be kept in local state after unmount or refresh if possible,
  // but React state is already ephemeral. We ensure it's not leaked to localStorage.

  // Queries e Mutations para persistência
  const { data: integrations, isLoading: loadingConfigs } = useQuery({
    queryKey: ["make-configs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("make_integrations")
        .select("*")
        .order("version", { ascending: false });
      if (error) throw error;
      return data as MakeIntegration[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Não autenticado");

      const latestVersion = integrations?.[0]?.version ?? 0;
      
      const { data, error } = await supabase
        .from("make_integrations")
        .insert({
          user_id: user.user.id,
          webhook_url: webhookUrl,
          hmac_secret: hmacSecret,
          version: latestVersion + 1,
        })
        .select()
        .maybeSingle();

      if (error) {
        console.error("[MakeIntegrationForm] Erro ao salvar integração:", error);
        throw error;
      }

      if (!data) {
        throw new Error("Falha ao salvar configuração: nenhum dado retornado.");
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["make-configs"] });
      toast.success("Configuração salva e versionada!");
    },
    onError: (err: any) => {
      toast.error(`Erro ao salvar: ${err.message}`);
    },
  });

  // ---- Bloco 1: Secret ----
  const [revealing, setRevealing] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const maskedSecret = "••••••••••••••••••••";

  // ---- Bloco 2: Webhook URL + teste ----
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const lineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (integrations?.[0]) {
      setWebhookUrl(integrations[0].webhook_url || "");
      setHmacSecret(integrations[0].hmac_secret || "");
    } else {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setWebhookUrl(saved);
    }
  }, [integrations]);

  const persistUrl = (url: string) => {
    setWebhookUrl(url);
    // Hardening: Webhook URL can contain sensitive tokens. 
    // We only keep it in memory (React state) to prevent persistence in localStorage.
    // If the user wants persistence, they must use "Salvar Versão" (backend).
    localStorage.removeItem(STORAGE_KEY);
  };

  const fireConfetti = () => {
    const rect = lineRef.current?.getBoundingClientRect();
    const origin = rect
      ? { x: (rect.left + rect.width / 2) / window.innerWidth, y: rect.top / window.innerHeight }
      : { x: 0.5, y: 0.5 };
    const palette = ["#10b981", "#34d399", "#a78bfa", "#60a5fa", "#fbbf24"];
    // Burst 1 — na linha APP→MAKE
    confetti({
      particleCount: 60,
      spread: 70,
      startVelocity: 30,
      gravity: 0.9,
      ticks: 120,
      origin,
      colors: palette,
      disableForReducedMotion: true,
    });
    // Burst 2 — central da viewport, mais largo, depois de 150ms
    setTimeout(() => {
      confetti({
        particleCount: 120,
        spread: 110,
        startVelocity: 45,
        gravity: 1,
        ticks: 180,
        origin: { x: 0.5, y: 0.35 },
        colors: palette,
        disableForReducedMotion: true,
      });
    }, 150);
  };

  const handleTest = async () => {
    if (!webhookUrl.trim()) {
      toast.error("Cole a URL do webhook do Make antes de testar.");
      return;
    }
    if (!webhookUrl.startsWith("https://")) {
      toast.error("A URL precisa ser HTTPS.");
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        toast.error("Sessão expirada. Recarregue a página.");
        setTesting(false);
        return;
      }
      const res = await fetch("/api/public/hooks/test-make-webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ webhook_url: webhookUrl }),
      });
      const data = (await res.json()) as TestResult;
      setTestResult(data);
      if (data.ok) {
        fireConfetti();
        toast.success("Make recebeu o payload! 🎉");
        // Estado "Sincronizando…" — entre o sucesso do POST e o refetch
        // do perfil. Evita que o usuário veja o pill amarelo "não conectado"
        // por uma fração de segundo enquanto o React Query revalida.
        setSyncing(true);
        try {
          await queryClient.invalidateQueries({ queryKey: ["profile"] });
          await queryClient.refetchQueries({ queryKey: ["profile"] });
        } finally {
          setSyncing(false);
        }
        setShowCelebration(true);
        // Auto-dismiss da celebração em 8s
        setTimeout(() => setShowCelebration(false), 8000);
      } else {
        toast.error(data.error ?? `Make respondeu HTTP ${data.status_code}`);
      }
    } catch (err) {
      toast.error((err as Error).message);
      setTestResult({
        ok: false,
        status_code: 0,
        latency_ms: 0,
        response_preview: "",
        error: (err as Error).message,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    persistUrl("");
    setTestResult(null);
    toast.info("Configuração limpa.");
  };

  const handleReveal = () => {
    if (!revealing && !confirmReveal) {
      setConfirmReveal(true);
      toast.warning("Tem certeza? Clique novamente para revelar.", { duration: 4000 });
      setTimeout(() => setConfirmReveal(false), 4000);
      return;
    }
    setRevealing((v) => !v);
    setConfirmReveal(false);
  };

  return (
    <div className="mx-auto h-full max-w-4xl overflow-auto p-4">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Integração Make.com</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            3 blocos visuais. Cole sua URL, clique em testar, veja o LED ficar verde.
          </p>
        </div>
        <MakeHealthLED hasWebhookUrl={Boolean(webhookUrl)} />
      </div>

      {/* Status ao vivo */}
      <div className="mb-5 space-y-5">
        <MakeStatusCard />
        <PublisherHealthCard />
      </div>

      <div className="space-y-5">
        {/* ============== Bloco 1: SECRET ============== */}
        <Card className="p-5">
          <BlockHeader
            num={1}
            icon={ShieldCheck}
            iconClass="bg-gradient-to-br from-emerald-500/20 to-amber-500/20 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30"
            title="Sua Assinatura de Segurança"
            subtitle="HMAC SHA-256 — protege todo callback contra invasão."
          />
          <div className="space-y-3">
            <Label className="text-xs">MAKE_WEBHOOK_SECRET</Label>
            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="Insira o segredo HMAC para segurança..."
                value={revealing ? hmacSecret : maskedSecret}
                onChange={(e) => setHmacSecret(e.target.value)}
                className="font-mono"
              />
              <Button
                type="button"
                size="icon"
                variant={confirmReveal ? "destructive" : "outline"}
                onClick={handleReveal}
                title={confirmReveal ? "Confirme novamente" : "Revelar"}
              >
                {revealing ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </Button>
            </div>
            <div className="flex items-center gap-2 rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-4" />
              <span>
                <strong>Segredo ativo</strong> e protegendo seus dados. Cadastre o mesmo valor em
                Make → Profile → Variables como <code>MAKE_WEBHOOK_SECRET</code>.
              </span>
            </div>
          </div>
        </Card>

        {/* ============== Bloco 2: WEBHOOK URL ============== */}
        <Card className="p-5">
          <BlockHeader
            num={2}
            icon={CloudUpload}
            iconClass="bg-gradient-to-br from-blue-500/20 to-cyan-500/20 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/30"
            title="Onde a Mágica Acontece"
            subtitle="Cole aqui a URL gerada pelo módulo Webhook do Make."
          />
          <div className="space-y-4">
            <div className="rounded-lg bg-blue-500/5 p-4 text-sm text-blue-700 dark:text-blue-300 border border-blue-500/10">
              <h4 className="font-bold flex items-center gap-2 mb-1">
                <span className="size-5 rounded-full bg-blue-500 text-white grid place-items-center text-[10px]">1</span>
                Instruções do Make.com
              </h4>
              <ol className="list-decimal list-inside space-y-2 text-xs opacity-90">
                <li>No Make, adicione um módulo <strong>Custom Webhook</strong>.</li>
                <li>Clique em "Add" e dê um nome (ex: "AutoPilot Webhook").</li>
                <li><strong>Copie a URL</strong> gerada pelo Make e cole no campo abaixo.</li>
                <li>Clique no botão <strong>Enviar Teste</strong> para o Make "aprender" o formato do JSON.</li>
              </ol>
            </div>

            <div className="space-y-3">
              <Label htmlFor="webhook-url" className="text-xs font-bold uppercase tracking-wider opacity-60">
                URL do Webhook (do Make.com)
              </Label>
              <Input
                id="webhook-url"
                type="url"
                placeholder="https://hook.eu2.make.com/abc123..."
                value={webhookUrl}
                onChange={(e) => persistUrl(e.target.value.trim())}
                className="font-mono text-sm border-blue-500/20 focus-visible:ring-blue-500"
              />
            </div>

            {/* Linha de conexão animada */}
            <div ref={lineRef} className="relative my-4 flex items-center justify-center gap-3">
              <div className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                APP
              </div>
              <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full transition-all",
                    testing
                      ? "w-full animate-pulse bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-500"
                      : testResult?.ok
                        ? "w-full bg-emerald-500"
                        : testResult && !testResult.ok
                          ? "w-full bg-destructive"
                          : "w-0",
                  )}
                />
              </div>
              <div className="grid size-10 place-items-center rounded-full bg-purple-500/10 text-xs font-bold text-purple-600 dark:text-purple-400">
                MAKE
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={handleTest} disabled={testing || syncing || !webhookUrl} className="gap-2">
                {testing || syncing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                {testing ? "Enviando…" : syncing ? "Sincronizando…" : "Enviar Teste"}
              </Button>

              <Button 
                variant="outline" 
                onClick={() => saveMutation.mutate()} 
                disabled={saveMutation.isPending || !webhookUrl}
                className="gap-2 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Salvar Versão
              </Button>

              {webhookUrl && (
                <Button variant="ghost" size="sm" onClick={handleClear} disabled={syncing} className="gap-1.5 text-muted-foreground">
                  <Trash2 className="size-3.5" />
                  Limpar
                </Button>
              )}
            </div>

            {/* Estado "Sincronizando…" — entre o POST OK e o refetch do perfil */}
            {syncing && (
              <div className="flex items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/5 px-3 py-2 text-xs animate-in fade-in" role="status" aria-live="polite">
                <Loader2 className="size-3.5 animate-spin text-blue-600" />
                <span className="text-blue-700 dark:text-blue-300">
                  Sincronizando status da integração com seu perfil…
                </span>
              </div>
            )}

            {/* Banner de celebração — auto-dismiss em 8s */}
            {showCelebration && testResult?.ok && (
              <div className="flex items-start gap-3 rounded-lg border border-emerald-500/40 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-blue-500/10 p-3 animate-in fade-in slide-in-from-top-2">
                <div className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <PartyPopper className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    🎉 Conexão estabelecida!
                  </div>
                  <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                    Make.com recebeu o payload em {testResult.latency_ms}ms.
                  </p>
                </div>
                <Button asChild size="sm" variant="secondary" className="gap-1.5 shrink-0">
                  <button type="button">
                    <Activity className="size-3.5" />
                    Verificar Saúde agora
                  </button>
                </Button>
                <button
                  type="button"
                  onClick={() => setShowCelebration(false)}
                  className="rounded p-1 text-emerald-700/60 hover:bg-emerald-500/20 dark:text-emerald-300/60"
                  aria-label="Dispensar"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            {/* Resultado */}
            {testResult && (
              <div
                className={cn(
                  "rounded-lg border p-3 text-sm animate-in fade-in slide-in-from-bottom-2",
                  testResult.ok
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-destructive/30 bg-destructive/5",
                )}
              >
                <div className="flex items-center gap-2 font-bold">
                  {testResult.ok ? (
                    <>
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Make recebeu o payload!
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="size-4 text-destructive" />
                      <span className="text-destructive">Falha no envio</span>
                    </>
                  )}
                  <span className="ml-auto text-xs font-normal text-muted-foreground">
                    HTTP {testResult.status_code || "—"} · {testResult.latency_ms}ms
                  </span>
                </div>
                {testResult.error && (
                  <div className="mt-2 font-mono text-[11px] text-destructive">{testResult.error}</div>
                )}
                {testResult.response_preview && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                      Ver resposta do Make
                    </summary>
                    <pre className="mt-1 max-h-40 overflow-auto rounded bg-background/60 p-2 font-mono text-[11px]">
                      {testResult.response_preview}
                    </pre>
                  </details>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* ============== Bloco 3: MAPPING ============== */}
        <MakeMappingTable />

        {/* ============== Bloco 4: HISTÓRICO DE VERSÕES ============== */}
        {integrations && integrations.length > 0 && (
          <Card className="p-5">
            <BlockHeader
              num={4}
              icon={History}
              iconClass="bg-gradient-to-br from-slate-500/20 to-slate-700/20 text-slate-600 dark:text-slate-400 ring-1 ring-slate-500/30"
              title="Histórico de Versões"
              subtitle="Restaure ajustes anteriores caso algo pare de funcionar."
            />
            <div className="space-y-3 mt-4">
              {integrations.slice(0, 5).map((version) => (
                <div 
                  key={version.id} 
                  className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30 text-sm"
                >
                  <div className="flex flex-col">
                    <span className="font-bold">Versão {version.version}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(version.created_at).toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex flex-col items-end text-[10px] text-muted-foreground max-w-[150px] truncate">
                      <span className="truncate w-full">{version.webhook_url}</span>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="h-8 text-xs hover:bg-primary/10 hover:text-primary"
                      onClick={() => {
                        setWebhookUrl(version.webhook_url || "");
                        setHmacSecret(version.hmac_secret || "");
                        toast.success(`Versão ${version.version} carregada nos campos!`);
                      }}
                    >
                      Carregar
                    </Button>
                  </div>
                </div>
              ))}
              {integrations.length > 5 && (
                <p className="text-[10px] text-center text-muted-foreground italic">
                  Exibindo as 5 versões mais recentes.
                </p>
              )}
            </div>
          </Card>
        )}

        {/* ============== Acordeão Avançado ============== */}
        <Card className="p-2 border-dashed bg-muted/20">
          <Accordion type="single" collapsible>
            <AccordionItem value="advanced" className="border-b-0">
              <AccordionTrigger className="px-3 hover:no-underline">
                <span className="flex items-center gap-2 text-sm font-bold">
                  ⚙️ Instruções de Segurança & Callback (Avançado)
                </span>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 px-3">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Fórmula HMAC manual (caso queira configurar você mesmo)
                  </h4>
                  <div className="rounded-md border border-border bg-muted/50 p-3 text-xs">
                    <div className="grid grid-cols-[80px_1fr] gap-2">
                      <div className="font-bold">Header:</div>
                      <code>x-make-signature</code>
                      <div className="font-bold">Value:</div>
                      <code className="break-all">
                        {`{{ sha256(toString(2.body), env.MAKE_WEBHOOK_SECRET) }}`}
                      </code>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Bodies de exemplo do callback
                    </h4>
                  </div>
                  <Tabs defaultValue="success">
                    <TabsList className="h-8">
                      <TabsTrigger value="success" className="text-xs">
                        Sucesso
                      </TabsTrigger>
                      <TabsTrigger value="error" className="text-xs">
                        Erro
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="success">
                      <div className="flex justify-end">
                        <CopyButton
                          label="Body sucesso"
                          value={`{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "status": "posted",
  "instagram_url": "https://instagram.com/p/ABC123"
}`}
                        />
                      </div>
                      <pre className="overflow-x-auto rounded-md border border-border bg-muted/50 p-3 font-mono text-xs">
{`{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "status": "posted",
  "instagram_url": "https://instagram.com/p/ABC123"
}`}
                      </pre>
                    </TabsContent>
                    <TabsContent value="error">
                      <div className="flex justify-end">
                        <CopyButton
                          label="Body erro"
                          value={`{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "status": "error",
  "error": "Mídia rejeitada pelo Instagram (formato inválido)"
}`}
                        />
                      </div>
                      <pre className="overflow-x-auto rounded-md border border-border bg-muted/50 p-3 font-mono text-xs">
{`{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "status": "error",
  "error": "Mídia rejeitada pelo Instagram (formato inválido)"
}`}
                      </pre>
                    </TabsContent>
                  </Tabs>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    SQL do cron (já agendado automaticamente)
                  </h4>
                  <pre className="overflow-x-auto rounded-md border border-border bg-muted/50 p-3 font-mono text-xs">
{`SELECT cron.schedule(
  'auto-pilot-tick-hourly',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := '[YOUR_APP_URL]/api/public/hooks/auto-pilot-tick',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);`}
                  </pre>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    URL do callback (cole no módulo HTTP do Make)
                  </h4>
                  <code className="block break-all rounded-md border border-border bg-muted/50 p-3 font-mono text-xs">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/api/public/hooks/make-callback`
                      : "/api/public/hooks/make-callback"}
                  </code>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </Card>
      </div>
    </div>
  );
}
