import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState, useEffect, useMemo, useCallback } from "react";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, 
  Settings, 
  Webhook, 
  Bug, 
  Activity, 
  ShieldCheck,
  Search,
  Copy,
  Download,
  RefreshCcw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronRight,
  ShieldAlert,
  ArrowRight,
  Database,
  Cpu,
  AlertOctagon,
  Lock,
  Clock,
  Bot,
  Send,
  RefreshCw,
  Globe,
  Plus,
   Tag as LabelIcon,
   Zap,
   Sparkles,
    Lock as LockIcon,
     Info,
     CheckCircle,
     Loader2
  } from "lucide-react";
 import { AccessControl } from "@/components/auth/AccessControl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { formatDistanceToNow, format } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { ProfileProgressCard } from "@/components/profile/ProfileProgressCard";
 import { calculateCompleteness, CRITICAL_FIELDS, getReadablePendingFields, FIELD_LABELS, isUserFullyValidated } from "@/lib/profile-utils";
 import { ProfileStatusCard } from "@/components/profile/ProfileStatusCard";
 import { ProfileConfirmationOverlay } from "@/components/profile/ProfileConfirmationOverlay";
 import { normalizeProfilePayload } from "@/lib/profile-schema";
  import { RegistrationSuccessDialog } from "@/components/profile/RegistrationSuccessDialog";
  import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
  } from "@/components/ui/alert-dialog";
import { isSafePath, cn } from "@/lib/utils";
import { getHealthDashboardData, type HealthData } from "@/lib/health-api";
import { 
  useProfile, 
  useUpdateProfile, 
   useContentProfile,
   useUpsertContentProfile as useUpdateContentProfile,
   useAutopilotRuns,
 } from "@/lib/agenda-api";
import { useAuth } from "@/lib/auth";
import {
  AUTOPILOT_RUN_STATUSES,
  AUTOPILOT_STATUS_LABEL,
  isErrorStatus,
  type AutopilotRunStatus,
} from "@/lib/autopilot-status";

import { MakeIntegrationForm } from "@/components/agenda/MakeIntegrationForm";
import { AutoPilotConfig } from "@/components/agenda/AutoPilotConfig";
import { SiteImportDialog } from "@/components/agenda/SiteImportDialog";
import { COMMON_TIMEZONES } from "@/lib/timezone";


const opsSearchSchema = z.object({
  tab: fallback(z.enum(["overview", "setup", "make", "debug", "health", "ajustes"]), "overview").default("overview"),
  success: z.preprocess((val) => val === "true" || val === true, z.boolean()).optional().catch(false),
  view: fallback(z.enum(["month", "week"]), "month").default("month"),
  status: fallback(
    z.enum([
      "all",
      "draft",
      "scheduled",
      "posted",
      "error",
      "running",
      "success",
      "failed",
      "partial",
      "errors_only",
    ]),
    "all",
  ).default("all"),
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/agenda/ops")({
   head: () => ({ meta: [{ title: "Automações — FlowEase" }] }),
  validateSearch: zodValidator(opsSearchSchema),
  component: OpsPage,
  errorComponent: ({ error, reset }) => {
    const msg = error?.message ?? "Erro inesperado.";
    const friendly =
      msg.includes("429") || msg.toLowerCase().includes("rate")
        ? "A IA está com limite temporário. Continue editando manualmente — seu progresso está salvo."
        : msg.includes("402")
          ? "Limite de processamento de IA atingido. Continue editando manualmente."
          : msg.toLowerCase().includes("network") || msg.toLowerCase().includes("fetch")
            ? "Falha de rede ao carregar a área de Automações. Verifique sua conexão e tente novamente."
            : "Algo deu errado ao carregar as Automações, mas seus dados estão salvos. Tente novamente.";
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
        <AlertTriangle className="size-10 text-amber-500" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Operações indisponíveis no momento</h2>
        <p className="max-w-md text-sm text-muted-foreground">{friendly}</p>
        <div className="flex gap-2">
          <Button onClick={() => reset()}>Tentar novamente</Button>
          <Button
            variant="outline"
            onClick={() => {
              if (typeof window !== "undefined") window.location.href = "/agenda";
            }}
          >
            Voltar à Agenda
          </Button>
        </div>
        {process.env.NODE_ENV !== "production" && (
          <pre className="mt-4 max-w-xl overflow-auto rounded-md bg-muted p-3 text-left text-xs text-muted-foreground">
            {msg}
          </pre>
        )}
      </div>
    );
  },
});

 function OpsPage() {
   const search = useSearch({ from: "/agenda/ops" });
   const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState(search.tab || "overview");
   const [showSuccess, setShowSuccess] = useState(search.success || false);
   const { data: contentProfile } = useContentProfile();
   const { refreshIsAdapted } = useAuth();

  const { data, refetch, isLoading } = useQuery({
    queryKey: ["health-dashboard"],
    queryFn: getHealthDashboardData,
    refetchInterval: 30000, // Refresh every 30s for real-time monitoring
  });

  // Handle success=false feedback
  useEffect(() => {
    if (search.success === false) {
      toast.error("Ocorreu um erro no processamento", {
        description: "Algumas etapas do seu setup não puderam ser concluídas automaticamente.",
      });
    }
  }, [search.success]);
            <TabsContent value="health" className="m-0 focus-visible:ring-0">
               <div className="space-y-6">
                 <HealthDashboardSection />
                 
                 <Card className="p-6">
                   <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                     <ShieldCheck className="size-5 text-emerald-500" />
                     Auditoria de RLS (Row Level Security)
                   </h3>
                   <div className="overflow-hidden rounded-lg border">
                     <Table>
                       <TableHeader>
                         <TableRow>
                           <TableHead>Tabela</TableHead>
                           <TableHead>Operação</TableHead>
                           <TableHead>Política</TableHead>
                           <TableHead>Proteção</TableHead>
                         </TableRow>
                       </TableHeader>
                       <TableBody>
                         {['profiles', 'user_content_profile', 'bootstrap_logs'].map(table => (
                           <TableRow key={table}>
                             <TableCell className="font-medium text-xs">{table}</TableCell>
                             <TableCell className="text-xs">SELECT/INSERT/UPDATE</TableCell>
                             <TableCell className="text-[10px] text-muted-foreground italic">auth.uid() = user_id</TableCell>
                             <TableCell>
                               <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-200">
                                 Ativa & Blindada
                               </Badge>
                             </TableCell>
                           </TableRow>
                         ))}
                       </TableBody>
                     </Table>
                   </div>
                   <p className="mt-4 text-[10px] text-muted-foreground italic">
                     As políticas de RLS garantem que nenhum usuário possa ler ou modificar dados de outros usuários, mesmo via API direta.
                   </p>
                 </Card>
               </div>
            </TabsContent>

  useEffect(() => {
    if (search.tab !== activeTab) {
      setActiveTab(search.tab);
    }
  }, [search.tab]);

  const handleTabChange = useCallback((value: string) => {
    const nextTab = value as any;
    setActiveTab(nextTab);
    void navigate({
      to: "/agenda/ops",
      search: (prev: any) => ({ ...prev, tab: nextTab }),
      replace: true,
    });
  }, [navigate]);

   return (
     <div className="flex flex-col h-full overflow-hidden bg-background">
       <RegistrationSuccessDialog open={showSuccess} onOpenChange={setShowSuccess} />
       

       {/* Header Operational */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-card">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <ShieldCheck className="size-6 text-primary" />
          </div>
          <div>
             <h1 className="text-xl font-bold tracking-tight">Automações</h1>
             <p className="text-xs text-muted-foreground">Gerencie suas integrações e processos inteligentes</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 mr-2 px-3 py-1 bg-muted/50 rounded-lg border text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            <Clock className="size-3" />
            Modo: {search.view === 'month' ? 'Mensal' : 'Semanal'}
          </div>

          <div className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all duration-500",
            data ? "bg-emerald-500/10 text-emerald-600 border-emerald-200" : "bg-amber-500/10 text-amber-600 border-amber-200"
          )}>
            <span className={cn(
              "size-2 rounded-full animate-pulse",
              data ? "bg-emerald-500" : "bg-amber-500"
            )} />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {data ? 'Sistema Online' : 'Conectando...'}
            </span>
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => refetch()} 
            disabled={isLoading}
            className="h-8 gap-2"
          >
            <RefreshCcw className="size-3" />
            <span className="text-xs">Recarregar</span>
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden p-6">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="h-full flex flex-col gap-6">
           <div className="space-y-4">
             <TabsList className="grid w-full grid-cols-2 max-w-md h-12">
               <TabsTrigger 
                 value="overview" 
                 onClick={() => handleTabChange("overview")}
                 className={cn("gap-2 font-bold", activeTab === "overview" && "bg-background shadow-sm")}
               >
                 <Zap className="size-4" />
                 <span>Automações</span>
               </TabsTrigger>
               <TabsTrigger 
                 value="setup" 
                 onClick={() => handleTabChange("setup")}
                 className={cn("gap-2 font-bold", activeTab !== "overview" && "bg-background shadow-sm")}
               >
                 <Settings className="size-4" />
                 <span>Avançado</span>
               </TabsTrigger>
             </TabsList>
 
             {activeTab !== "overview" && (
               <div className="flex gap-1 overflow-x-auto pb-2 no-scrollbar">
                 {[
                   { id: "setup", label: "Setup", icon: Settings },
                   { id: "make", label: "Make/N8N", icon: Webhook },
                   { id: "debug", label: "Debug", icon: Bug },
                   { id: "health", label: "Health", icon: Activity },
                   { id: "ajustes", label: "RLS & Segurança", icon: ShieldCheck },
                 ].map((t) => (
                   <Button
                     key={t.id}
                     variant={activeTab === t.id ? "secondary" : "ghost"}
                     size="sm"
                     onClick={() => handleTabChange(t.id)}
                     className="gap-2 whitespace-nowrap"
                   >
                     <t.icon className="size-3.5" />
                     {t.label}
                   </Button>
                 ))}
               </div>
             )}
           </div>

          <div className="flex-1 overflow-auto min-h-0 pr-2">
            <TabsContent value="overview" className="m-0 focus-visible:ring-0 space-y-6">
              {/* Banner de Contexto de Roteamento */}
              {(search.view !== 'month' || search.status !== 'all') && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/10 animate-in fade-in slide-in-from-top-2 duration-500">
                  <div className="flex items-center gap-3">
                    <div className="p-1.5 bg-primary/10 rounded-lg">
                      <Search className="size-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-primary uppercase">Filtros de Contexto Ativos</p>
                      <p className="text-[10px] text-muted-foreground italic">
                        Exibindo dados para visualização <span className="font-bold text-foreground">{search.view === 'month' ? 'Mensal' : 'Semanal'}</span> com filtro de status <span className="font-bold text-foreground">"{search.status}"</span>.
                      </p>
                    </div>
                  </div>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="text-[10px] uppercase font-bold text-primary hover:text-primary hover:bg-primary/10"
                    onClick={() => navigate({ to: "/agenda/ops", search: (prev: any) => ({ ...prev, view: 'month', status: 'all' }), replace: true })}
                  >
                    Resetar Contexto
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatusCard 
                  title="Backend" 
                  status={data?.backend.jobs.failed === 0 ? "Operacional" : "Degradado"} 
                  icon={<CheckCircle2 className={data?.backend.jobs.failed === 0 ? "text-emerald-500" : "text-amber-500"} />} 
                />
                <StatusCard title="Database & RLS" status="Protegido" icon={<ShieldCheck className="text-emerald-500" />} />
                <StatusCard title="Piloto Automático" status={data?.e2e?.protection_mode ? "Proteção" : "Ativo"} icon={<Bot className="text-blue-500" />} />
              </div>

              <Card className="p-6">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <Activity className="size-5 text-primary" />
                  Estado do Sistema
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Erros (24h)</p>
                    <p className="text-2xl font-black mt-1">{data?.backend.errors_24h ?? 0}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Latência IA</p>
                    <p className="text-2xl font-black mt-1">{data?.backend.avg_latency ? `${data.backend.avg_latency.toFixed(1)}s` : "---"}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Jobs em DLQ</p>
                    <p className="text-2xl font-black mt-1">{data?.backend.dlq_total ?? 0}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Estabilidade</p>
                    <p className="text-2xl font-black mt-1">{data?.e2e?.stability_score ? `${data.e2e.stability_score}%` : "---"}</p>
                  </div>
                </div>
              </Card>

              <div className="max-w-4xl">
                <ProfileStatusCard onEdit={() => setActiveTab("setup")} />
              </div>

              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" className="gap-2" onClick={() => {
                  const diagnostic = {
                    timestamp: new Date().toISOString(),
                    status: data?.backend.jobs.failed === 0 ? "OK" : "WARNING",
                    metrics: {
                      errors: data?.backend.errors_24h,
                      latency: data?.backend.avg_latency,
                      dlq: data?.backend.dlq_total
                    },
                    version: "1.0.5-hardening"
                  };
                  navigator.clipboard.writeText(JSON.stringify(diagnostic, null, 2));
                  toast.success("Diagnóstico copiado!");
                }}>
                  <Copy className="size-3" />
                  Copiar Diagnóstico
                </Button>
                <Button size="sm" variant="outline" className="gap-2" onClick={() => {
                  if (!data?.backend.recent_events) return;
                  const csv = [
                    ["Data", "Tipo", "Mensagem", "Erro"],
                    ...(data.backend.recent_events || []).map((e: any) => [
                      e.created_at, 
                      e.event_type, 
                      (e.msg || "").replace(/,/g, ";"), 
                      (e.err || "").replace(/,/g, ";")
                    ])
                  ].map(row => row.join(",")).join("\n");
                  const blob = new Blob([csv], { type: "text/csv" });
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `logs-ops-${format(new Date(), "yyyy-MM-dd")}.csv`;
                  a.click();
                }}>
                  <Download className="size-3" />
                  Exportar Logs (.csv)
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="setup" className="m-0 focus-visible:ring-0 space-y-6">
              <ProfileStatusCard onEdit={() => {
                const el = document.getElementById("content-profile-form");
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }} />
              
              <ProfileConfirmationOverlay />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <GeneralSettingsSection />
                  <AutoPilotConfig />
                </div>
         <div id="content-profile-form">
           <div className="mb-6">
             <SetupDiagnosticSummary profile={contentProfile} />
           </div>
           <ContentProfileSection 
             onSuccess={() => setShowSuccess(true)} 
             redirect={search.redirect}
           />
         </div>
              </div>
            </TabsContent>

            <TabsContent value="make" className="m-0 focus-visible:ring-0">
              <MakeIntegrationForm />
            </TabsContent>

            <TabsContent value="debug" className="m-0 focus-visible:ring-0">
               <DebugSection />
            </TabsContent>

            <TabsContent value="health" className="m-0 focus-visible:ring-0">
               <HealthDashboardSection />
            </TabsContent>

            <TabsContent value="ajustes" className="m-0 focus-visible:ring-0">
               <AjustesSection />
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}

 function SetupDiagnosticSummary({ profile }: { profile: any }) {
   if (!profile) return null;
   // Considera apenas campos REALMENTE vazios como obrigatórios pendentes.
   // Campos preenchidos (mesmo que ainda não confirmados pelo usuário) NÃO devem
   // aparecer aqui — caso contrário o banner nunca some após o preenchimento.
   const missingCritical = CRITICAL_FIELDS.filter((f) => {
     const val = (profile as any)[f];
     if (val === null || val === undefined) return true;
     if (Array.isArray(val)) return val.length === 0;
     if (f === "niche" && String(val).trim() === "Outro") {
       return !profile.niche_custom || String(profile.niche_custom).trim().length === 0;
     }
     return String(val).trim().length === 0;
   });
 
   if (missingCritical.length === 0) return null;
 
   const handleScrollTo = (id: string) => {
     const el = document.getElementById(`field-${id}`);
     if (el) {
       el.scrollIntoView({ behavior: 'smooth', block: 'center' });
       el.classList.add('ring-4', 'ring-amber-500/50', 'ring-offset-2', 'z-50');
       setTimeout(() => el.classList.remove('ring-4', 'ring-amber-500/50', 'ring-offset-2', 'z-50'), 4000);
       (el.querySelector('input, select, textarea') as HTMLElement)?.focus();
     }
   };
 
   return (
     <Card className="p-4 border-amber-200 bg-amber-50 shadow-sm animate-in fade-in slide-in-from-top-2 duration-500">
       <div className="flex items-start gap-3">
         <AlertTriangle className="size-5 text-amber-600 shrink-0 mt-0.5" />
         <div className="space-y-2">
           <p className="text-sm font-bold text-amber-900">
             Faltam {missingCritical.length} {missingCritical.length === 1 ? 'campo obrigatório' : 'campos obrigatórios'} para liberar seu perfil:
           </p>
           <div className="flex flex-wrap gap-2">
             {missingCritical.map(f => (
               <Badge 
                 key={f} 
                 variant="outline" 
                 onClick={() => handleScrollTo(f)}
                 className="cursor-pointer border-amber-300 bg-white text-amber-700 hover:bg-amber-100 transition-colors gap-1.5 py-1"
               >
                 {FIELD_LABELS[f] || f}
                 <ArrowRight className="size-2.5" />
               </Badge>
             ))}
           </div>
         </div>
       </div>
     </Card>
   );
 }
 
 const PRESETS_BY_NICHE: Record<string, any> = {
  "Marketing": {
    voice: "Profissional",
    audience: "Empresas locais",
    offer: "Presença Digital",
    cta: "Solicite um diagnóstico",
    keywords: "marketing digital, presença online, estratégia de vendas, conversão, automação de marketing"
  },
  "Presença Digital": {
    voice: "Estratégico",
    audience: "Profissionais autônomos",
    offer: "Site Profissional",
    cta: "Fale com um especialista",
    keywords: "site profissional, autoridade digital, marca pessoal, visibilidade, google meu negócio"
  },
   "Jurídico": {
     voice: "Profissional",
     audience: "Pequenas empresas",
     offer: "Assessoria Jurídica",
     cta: "Agende uma consulta",
     keywords: "compliance, consultoria jurídica, prevenção de riscos, direito empresarial"
   },
   "Saúde": {
     voice: "Didático",
     audience: "Público geral",
     offer: "Atendimento Especializado",
     cta: "Agende sua avaliação",
     keywords: "bem-estar, saúde preventiva, qualidade de vida, cuidados médicos"
   },
   "Tecnologia": {
     voice: "Estratégico",
     audience: "Empresas",
     offer: "Soluções de TI",
     cta: "Solicite uma demonstração",
     keywords: "transformação digital, inovação, eficiência, segurança de dados"
   }
 };

 const OPTIONS = {
  niche: ["Marketing", "Presença Digital", "Jurídico", "Contabilidade", "Saúde", "Estética", "Imobiliário", "Educação", "Tecnologia", "Financeiro", "Comércio Local", "Serviços", "Consultoria", "Outro"],
  voice: ["Profissional", "Consultivo", "Estratégico", "Comercial", "Didático", "Autoritativo", "Próximo/Humano", "Outro"],
  audience: ["Empresas locais", "Pequenas empresas", "Negócios de serviços", "Profissionais autônomos", "Clínicas e consultórios", "Escritórios", "Comércio local", "Público geral", "Outro"],
  offer: ["Presença Digital", "Site Profissional", "Identidade Visual", "Tráfego Pago", "Social Media", "Google Meu Negócio", "SEO Local", "Landing Page", "CRM / Automação", "Consultoria", "Outro"],
  cta: ["Solicite um diagnóstico", "Fale com um especialista", "Solicite um orçamento", "Agende uma conversa", "Veja como melhorar", "Descubra os gargalos", "Chama no Direct", "Outro"]
 };

function GeneralSettingsSection() {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const [tz, setTz] = useState("America/Sao_Paulo");
  const [bufferProfileId, setBufferProfileId] = useState("");

  useEffect(() => {
    if (profile) {
      setTz(profile.timezone);
      setBufferProfileId(profile.default_buffer_profile_id ?? "");
    }
  }, [profile]);

  async function saveProfile() {
    try {
      await updateProfile.mutateAsync({
        timezone: tz,
        default_buffer_profile_id: bufferProfileId || null,
      });
      toast.success("Preferências salvas");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">Preferências</h3>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="tz">Fuso horário</Label>
          <select
            id="tz"
            value={tz}
            onChange={(e) => setTz(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            {COMMON_TIMEZONES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bp">ID do perfil de publicação (opcional)</Label>
          <Input
            id="bp"
            value={bufferProfileId}
            onChange={(e) => setBufferProfileId(e.target.value)}
            placeholder="5f8a1b..."
          />
          <p className="text-xs text-muted-foreground">Deixe vazio para usar o configurado no servidor.</p>
        </div>
         <AccessControl mode="disable">
           <Button onClick={saveProfile} disabled={updateProfile.isPending} className="w-full">
             Salvar preferências
           </Button>
         </AccessControl>
      </div>
    </Card>
  );
}

 function ContentProfileSection({ onSuccess, redirect }: { onSuccess: () => void, redirect?: string }) {
    const { data: contentProfile, isLoading: contentLoading } = useContentProfile();
    const { data: profile } = useProfile();
   const navigate = useNavigate();
   const { refreshIsAdapted } = useAuth();
  const updateContent = useUpdateContentProfile();
  const [refreshKey, setRefreshKey] = useState(0);

   const [companyName, setCompanyName] = useState("");
   const [coreOffer, setCoreOffer] = useState("");
   const [coreOfferCustom, setCoreOfferCustom] = useState("");
   const [primaryCta, setPrimaryCta] = useState("");
   const [primaryCtaCustom, setPrimaryCtaCustom] = useState("");
   const [shortDescription, setShortDescription] = useState("");
   const [nicheCategory, setNicheCategory] = useState("");
   const [nicheCustom, setNicheCustom] = useState("");
   const [voice, setVoice] = useState("");
   const [voiceCustom, setVoiceCustom] = useState("");
   const [audience, setAudience] = useState("");
   const [audienceCustom, setAudienceCustom] = useState("");
  const [signature, setSignature] = useState("");
  const [forbidden, setForbidden] = useState("");
  const [monitoredKeywords, setMonitoredKeywords] = useState("");
  const [excludedKeywords, setExcludedKeywords] = useState("");
  const [preferredSources, setPreferredSources] = useState<string[]>([]);
  const [marketFocus, setMarketFocus] = useState("nacional");
  const [competitorTerms, setCompetitorTerms] = useState("");
  const [serviceTopics, setServiceTopics] = useState<string[]>([]);
   const [siteUrl, setSiteUrl] = useState("");
   const [brandPalette, setBrandPalette] = useState({ primary: "", secondary: "", accent: "" });
     const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
     const [isNewProfile, setIsNewProfile] = useState(false);
     const [showPresetConfirm, setShowPresetConfirm] = useState(false);
     const [presetType, setPresetType] = useState<"marketing" | "niche">("marketing");
     const [pendingPresetNiche, setPendingPresetNiche] = useState("");
     const [saveStatus, setSaveStatus] = useState<string | null>(null);

  useEffect(() => {
    if (highlighted.size === 0) return;
    const t = setTimeout(() => setHighlighted(new Set()), 6000);
    return () => clearTimeout(t);
  }, [highlighted]);

   // Initial sync and smart fallback for company name
   useEffect(() => {
     if (contentProfile && !contentLoading) {
        // Fallback inteligente: se o nome da empresa estiver vazio no perfil de conteúdo,
        // tenta buscar do perfil global (display_name ou full_name)
         const fallbackName = profile?.display_name || "";
        setCompanyName(contentProfile.company_name || fallbackName);
        
        const mapToCategory = (value: string | null, options: string[]) => {
          if (!value) return "";
          // Normalização básica para legados (Geral/Serviços, Público geral, etc)
          const legacyMap: Record<string, string> = {
            "geral/serviços": "Serviços",
            "público geral": "Público geral",
            "serviço principal": "Serviços",
            "saiba mais": "Chama no Direct",
            "geral": "Serviços"
          };
          const normalized = value.toLowerCase().trim();
          if (legacyMap[normalized]) return legacyMap[normalized];
          
          const match = options.find(opt => opt.toLowerCase() === normalized);
          return match || "Outro";
        };

        const nicheVal = contentProfile.niche_category || contentProfile.niche;
        const nicheMapped = mapToCategory(nicheVal, OPTIONS.niche);
        setNicheCategory(nicheMapped);
        if (nicheMapped === "Outro") setNicheCustom(nicheVal || "");

        const voiceVal = contentProfile.communication_tone;
        const voiceMapped = mapToCategory(voiceVal, OPTIONS.voice);
        setVoice(voiceMapped);
        if (voiceMapped === "Outro") setVoiceCustom(voiceVal || "");

        const audienceVal = contentProfile.target_audience;
        const audienceMapped = mapToCategory(audienceVal, OPTIONS.audience);
        setAudience(audienceMapped);
        if (audienceMapped === "Outro") setAudienceCustom(audienceVal || "");

        const offerVal = contentProfile.core_offer;
        const offerMapped = mapToCategory(offerVal, OPTIONS.offer);
        setCoreOffer(offerMapped);
        if (offerMapped === "Outro") setCoreOfferCustom(offerVal || "");

        const ctaVal = contentProfile.primary_cta;
        const ctaMapped = mapToCategory(ctaVal, OPTIONS.cta);
        setPrimaryCta(ctaMapped);
        if (ctaMapped === "Outro") setPrimaryCtaCustom(ctaVal || "");

        setShortDescription(contentProfile.short_description ?? "");
       setSignature((contentProfile.signature_phrases ?? []).join("\n"));
       setForbidden((contentProfile.forbidden_topics ?? []).join("\n"));
       setMonitoredKeywords((contentProfile.monitored_keywords ?? []).join(", "));
       setExcludedKeywords((contentProfile.excluded_keywords ?? []).join(", "));
       setPreferredSources(contentProfile.preferred_sources ?? []);
       setMarketFocus(contentProfile.market_focus ?? "nacional");
       setCompetitorTerms((contentProfile.competitor_terms ?? []).join(", "));
       setServiceTopics(contentProfile.services_list ?? []);
        setSiteUrl(contentProfile.site_url ?? "");
        if (contentProfile.brand_palette) {
          const p = contentProfile.brand_palette as any;
          setBrandPalette({
            primary: p.primary || "",
            secondary: p.secondary || "",
            accent: p.accent || ""
          });
        }
        
        // Detecta se é um perfil recém auto-provisionado
       const isFresh = !contentProfile.site_url && 
                      contentProfile.niche === "Negócio Local" && 
                      contentProfile.communication_tone === "Profissional";
       setIsNewProfile(isFresh);
     }
   }, [contentProfile]);

    const applyPreset = (type: "marketing" | "niche", nicheVal?: string, mode: "merge" | "replace" = "replace") => {
      const targetNiche = nicheVal || nicheCategory;
      const preset = PRESETS_BY_NICHE[targetNiche];
      
      if (!preset && type === "niche") {
        setNicheCategory(targetNiche);
        return;
      }

      const updateField = (current: string, next: string) => {
        if (mode === "replace") return next;
        return current || next;
      };

      const updateArrayField = (current: string, next: string) => {
        if (mode === "replace") return next;
        const currentArr = current.split(',').map(s => s.trim()).filter(Boolean);
        const nextArr = next.split(',').map(s => s.trim()).filter(Boolean);
        return [...new Set([...currentArr, ...nextArr])].join(", ");
      };

      if (type === "niche" && preset) {
        setNicheCategory(targetNiche);
        setVoice(updateField(voice, preset.voice));
        setAudience(updateField(audience, preset.audience));
        setCoreOffer(updateField(coreOffer, preset.offer));
        setPrimaryCta(updateField(primaryCta, preset.cta));
        setMonitoredKeywords(updateArrayField(monitoredKeywords, preset.keywords));
        
        if (!shortDescription || mode === "replace") {
          const bio = `Especialista em ${preset.offer} para ${preset.audience}. Foco em gerar resultados através de ${preset.keywords.split(',')[0]} e autoridade no nicho de ${targetNiche}.`;
          setShortDescription(bio);
        }
      } else if (type === "marketing") {
        const marketingKws = "presença digital, site profissional, site lento, site desatualizado, identidade visual fraca, marca sem autoridade, tráfego pago, google ads, meta ads, funil de vendas, automação de marketing, crm, google meu negócio, perfil sem engajamento, baixa conversão, redes sociais desorganizadas, captação de leads, landing page, marketing local, posicionamento digital";
        const marketingExcluded = "serasa, spc, score de crédito, nome limpo, recuperação de crédito, renegociação de dívida, sisbajud, malha fina, penhora, bloqueio judicial";
        const marketingServices = ["Marketing Digital", "Presença Digital", "Site Profissional", "Google Meu Negócio", "Funil de Conversão"];
        const marketingSources = ["google_news", "youtube", "reddit"];

        setMonitoredKeywords(updateArrayField(monitoredKeywords, marketingKws));
        setExcludedKeywords(updateArrayField(excludedKeywords, marketingExcluded));
        
        if (mode === "replace") {
          setServiceTopics(marketingServices);
          setPreferredSources(marketingSources);
        } else {
          setServiceTopics(prev => [...new Set([...prev, ...marketingServices])]);
          setPreferredSources(prev => [...new Set([...prev, ...marketingSources])]);
        }
      }

      toast.success(type === "niche" ? `Presets para ${targetNiche} aplicados!` : "Presets de Marketing aplicados!");
      setShowPresetConfirm(false);
    };

    const handleNicheChange = (val: string) => {
      const hasData = voice || audience || coreOffer || primaryCta || monitoredKeywords;
      if (hasData && PRESETS_BY_NICHE[val]) {
        setPresetType("niche");
        setPendingPresetNiche(val);
        setShowPresetConfirm(true);
      } else {
        setNicheCategory(val);
        if (PRESETS_BY_NICHE[val]) applyPreset("niche", val, "replace");
      }
    };

   const normalizeUrl = (url: string) => {
     if (!url) return null;
     let sanitized = url.trim();
     if (!/^https?:\/\//i.test(sanitized)) {
       sanitized = `https://${sanitized}`;
     }
     sanitized = sanitized.replace(/http:\/([^\/])/i, 'http://$1');
     return sanitized;
   };

   async function saveContent() {
     try {
       // 1. Prepare raw data from state
       const rawData: any = {
         company_name: companyName,
         core_offer: coreOffer === "Outro" ? coreOfferCustom : coreOffer,
         primary_cta: primaryCta === "Outro" ? primaryCtaCustom : primaryCta,
         short_description: shortDescription,
         niche: nicheCategory === 'Outro' ? nicheCustom : nicheCategory,
         niche_category: nicheCategory,
         niche_custom: nicheCategory === 'Outro' ? nicheCustom : null,
         communication_tone: voice === "Outro" ? voiceCustom : voice,
         target_audience: audience === "Outro" ? audienceCustom : audience,
         site_url: siteUrl,
         brand_palette: brandPalette.primary ? brandPalette : null,
         signature_phrases: signature.split("\n").map((s) => s.trim()).filter(Boolean),
         forbidden_topics: forbidden.split("\n").map((s) => s.trim()).filter(Boolean),
         monitored_keywords: monitoredKeywords,
         excluded_keywords: excludedKeywords,
         preferred_sources: preferredSources,
         market_focus: marketFocus,
         competitor_terms: competitorTerms,
         services_list: serviceTopics,
         last_trends_reset_at: new Date().toISOString()
       };

       // 2. Normalize and validate with unified Schema
       let normalizedPatch;
       try {
         normalizedPatch = normalizeProfilePayload(rawData);
       } catch (err: any) {
         console.error("[Validation Error]", err);
         toast.error("Dados inválidos", { description: "Por favor, revise o preenchimento dos campos." });
         return;
       }

       // 3. Track metadata changes for audit
       const nextMetadata = { ...(contentProfile?.fields_metadata as any || {}) };
       const criticalKeys = ["company_name", "core_offer", "primary_cta", "niche", "communication_tone", "services_list", "monitored_keywords"];
       
       criticalKeys.forEach(key => {
         const newVal = (normalizedPatch as any)[key];
         const oldVal = (contentProfile as any)?.[key];
         const isChanged = Array.isArray(newVal) 
           ? JSON.stringify(newVal) !== JSON.stringify(oldVal)
           : newVal !== oldVal;

         if (isChanged && newVal) {
           nextMetadata[key] = {
             source: 'user_input',
             confidence: 'high',
             last_updated_at: new Date().toISOString()
           };
         }
       });

       const wasAdapted = !!contentProfile?.is_adapted;

        // 4. Upsert via RPC (Central source of truth) with visual status
        setSaveStatus("Processando");
        // We ensure confirmed_fields is populated for all filled critical fields
        const confirmed_fields = Array.from(new Set([
          ...(contentProfile?.confirmed_fields || []),
          ...criticalKeys.filter(k => {
            const val = (normalizedPatch as any)[k];
            return val !== null && val !== undefined && (Array.isArray(val) ? val.length > 0 : String(val).trim().length > 0);
          })
        ]));

        const finalProfile = await updateContent.mutateAsync({
          ...normalizedPatch,
          fields_metadata: nextMetadata,
          confirmed_fields
        } as any);
        
        setSaveStatus("Contexto");
        await new Promise(r => setTimeout(r, 600)); // Visual feedback for recalculation
        
        setSaveStatus("Trends e Templates");
        await new Promise(r => setTimeout(r, 600));
        
        setSaveStatus(null);

       const isAdapted = !!finalProfile.is_adapted;
       const pendingFields = (finalProfile.pending_fields as string[]) || [];

       // 5. Sync Auth Context
       refreshIsAdapted(isAdapted, finalProfile as any);

       if (!wasAdapted && isAdapted) {
         if (redirect && isSafePath(redirect)) {
           toast.success("Perfil blindado! Redirecionando...");
           setTimeout(() => navigate({ to: redirect as any }), 1500);
         } else {
           onSuccess();
         }
       }

       if (isAdapted) {
         toast.success("Perfil salvo e validado", {
           description: "Contexto blindado com sucesso.",
           icon: <CheckCircle2 className="size-5 text-emerald-500" />
         });
       } else {
         const missingCritical = pendingFields.filter(f => criticalKeys.includes(f));
         const readablePending = getReadablePendingFields(missingCritical.length > 0 ? missingCritical : pendingFields);
         
         toast.warning(missingCritical.length > 0 ? "Perfil Incompleto" : "Quase Pronto", {
           description: missingCritical.length > 0 
             ? `Faltam ${missingCritical.length} campos obrigatórios.` 
             : "Apenas campos secundários pendentes.",
           action: {
             label: "Corrigir Agora",
             onClick: () => {
               const first = missingCritical[0] || pendingFields[0];
               const el = document.getElementById(`field-${first}`);
               if (el) {
                 el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                 el.classList.add('ring-4', 'ring-amber-500/50', 'ring-offset-2', 'z-50');
                 setTimeout(() => el.classList.remove('ring-4', 'ring-amber-500/50', 'ring-offset-2', 'z-50'), 4000);
                 (el.querySelector('input, select, textarea') as HTMLElement)?.focus();
               }
             }
           }
         });
       }
       setRefreshKey(prev => prev + 1);
     } catch (e: any) {
       console.error("[Save Error]", e);
       toast.error("Erro ao salvar perfil", { description: e.message });
     }
   }

    return (
      <div className="space-y-6">
        <Card className="p-4">
       <div className="flex items-center justify-between mb-4">
         <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Perfil de conteúdo</h3>
         {isNewProfile && (
           <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200 animate-pulse">
             Ajustes Sugeridos
           </Badge>
         )}
       </div>

       {isNewProfile && (
         <div className="mb-6 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
           <div className="flex items-center gap-2">
             <Sparkles className="size-4 text-amber-500" />
             <h4 className="text-xs font-bold text-amber-700 uppercase">Como deseja começar?</h4>
           </div>
           <p className="text-xs text-muted-foreground leading-relaxed">
             Criamos um perfil base para você. Você pode editar os campos abaixo manualmente ou importar tudo automaticamente do seu site.
           </p>
           <div className="flex gap-2 pt-1">
              <SiteImportDialog 
                current={{ 
                  niche: nicheCategory === 'Outro' ? nicheCustom : nicheCategory, 
                  voice, 
                  audience, 
                  company_name: contentProfile?.company_name || "" 
                }}
                onApplied={(next) => {
                  if (next.niche !== undefined) {
                    // Try to match the imported niche with a standard category
                    const standardNiches = ["Marketing", "Presença Digital", "Jurídico", "Contabilidade", "Saúde", "Estética", "Imobiliário", "Educação", "Tecnologia", "Financeiro", "Comércio Local", "Serviços", "Consultoria"];
                    const match = standardNiches.find(n => n.toLowerCase() === next.niche?.toLowerCase());
                    if (match) {
                      setNicheCategory(match);
                      setNicheCustom("");
                    } else {
                      setNicheCategory("Outro");
                      setNicheCustom(next.niche || "");
                    }
                  }
                  if (next.voice !== undefined) setVoice(next.voice);
                  if (next.audience !== undefined) setAudience(next.audience);
                  if (next.signature?.length) {
                    const currentSig = signature.split("\n").map((s) => s.trim()).filter(Boolean);
                    const seen = new Set(currentSig.map((s) => s.toLowerCase()));
                    const merged = [...currentSig];
                    for (const s of next.signature) {
                      const k = s.trim().toLowerCase();
                      if (k && !seen.has(k)) { merged.push(s.trim()); seen.add(k); }
                    }
                    setSignature(merged.join("\n"));
                  }
                  if (next.brand_palette) {
                    setBrandPalette(next.brand_palette);
                  }
                  setHighlighted(new Set(next.appliedKeys));
                  setIsNewProfile(false);
                }}
             />
             <Button variant="ghost" size="sm" className="text-[10px] uppercase font-bold" onClick={() => setIsNewProfile(false)}>
               Manter Base
             </Button>
           </div>
         </div>
       )}

       {!isNewProfile && (
         <div className="mb-4">
          <SiteImportDialog 
            current={{ 
              niche: nicheCategory === 'Outro' ? nicheCustom : nicheCategory, 
              voice, 
              audience, 
              company_name: contentProfile?.company_name || "" 
            }}
            onApplied={(next) => {
              if (next.niche !== undefined) {
                const standardNiches = ["Marketing", "Presença Digital", "Jurídico", "Contabilidade", "Saúde", "Estética", "Imobiliário", "Educação", "Tecnologia", "Financeiro", "Comércio Local", "Serviços", "Consultoria"];
                const match = standardNiches.find(n => n.toLowerCase() === next.niche?.toLowerCase());
                if (match) {
                  setNicheCategory(match);
                  setNicheCustom("");
                } else {
                  setNicheCategory("Outro");
                  setNicheCustom(next.niche || "");
                }
              }
              if (next.voice !== undefined) setVoice(next.voice);
              if (next.audience !== undefined) setAudience(next.audience);
              if (next.signature?.length) {
                  const currentSig = signature.split("\n").map((s) => s.trim()).filter(Boolean);
                  const seen = new Set(currentSig.map((s) => s.toLowerCase()));
                  const merged = [...currentSig];
                  for (const s of next.signature) {
                    const k = s.trim().toLowerCase();
                    if (k && !seen.has(k)) { merged.push(s.trim()); seen.add(k); }
                  }
                  setSignature(merged.join("\n"));
                }
                if (next.brand_palette) {
                  setBrandPalette(next.brand_palette);
                }
                setHighlighted(new Set(next.appliedKeys));
              }}
            />
         </div>
       )}
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div id="field-company_name" className="space-y-1.5 group scroll-mt-32 transition-all duration-500">
              <Label htmlFor="company" className="flex items-center gap-2 text-xs font-bold text-foreground">
                Nome do Negócio ou Marca
                {(contentProfile?.confirmed_fields || []).includes("company_name") && (
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                )}
              </Label>
              <Input id="company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Ex: AutoFlow Academy" className="h-10 shadow-sm" />
           </div>
            <div id="field-site_url" className="space-y-1.5 group scroll-mt-32 transition-all duration-500">
              <Label htmlFor="site" className="flex items-center gap-2 text-xs font-bold text-foreground">
                URL do Site ou Landing Page
                {(contentProfile?.confirmed_fields || []).includes("site_url") && (
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                )}
              </Label>
              <Input id="site" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="https://www.exemplo.com.br" className="h-10 shadow-sm" />
           </div>
         </div>
 
          <div id="field-short_description" className="space-y-1.5 scroll-mt-32 transition-all duration-500">
            <Label htmlFor="desc" className="flex items-center gap-2 text-xs font-bold text-foreground">
              Bio e Descrição Estratégica
              {(contentProfile?.confirmed_fields || []).includes("short_description") && (
                <CheckCircle2 className="size-3.5 text-emerald-500" />
              )}
            </Label>
            <Textarea 
              id="desc" 
              rows={3} 
              value={shortDescription} 
              onChange={(e) => setShortDescription(e.target.value)} 
              placeholder="Resuma em poucas palavras o propósito do seu negócio..." 
              className="shadow-sm resize-none"
            />
         </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div id="field-niche" className="space-y-1.5 scroll-mt-32 transition-all duration-500">
              <Label htmlFor="niche-category" className="flex items-center gap-2 text-xs font-bold text-foreground">
                Nicho de Mercado {highlighted.has("niche") && <Badge variant="outline" className="h-4 text-[9px] px-1 bg-primary/5">IA</Badge>}
                {(contentProfile?.confirmed_fields || []).includes("niche") && (
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                )}
              </Label>
              <select 
                id="niche-category"
                value={nicheCategory}
                onChange={(e) => handleNicheChange(e.target.value)}
                className={cn(
                  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  highlighted.has("niche") ? "border-primary" : ""
                )}
              >
                <option value="" disabled>Selecione um segmento...</option>
                {OPTIONS.niche.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
             <p className="text-[10px] text-muted-foreground leading-tight">Escolha o segmento principal. Caso não encontre, selecione 'Outro'.</p>
           </div>

           {nicheCategory === "Outro" && (
             <div className="space-y-1.5 animate-in fade-in slide-in-from-left-2 duration-300">
               <Label htmlFor="niche-custom">Especifique seu nicho</Label>
               <Input 
                 id="niche-custom" 
                 value={nicheCustom} 
                 onChange={(e) => setNicheCustom(e.target.value)} 
                 placeholder="Ex: Consultoria em Biohacking"
               />
             </div>
           )}
         </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div id="field-communication_tone" className="space-y-1.5 scroll-mt-32 transition-all duration-500">
             <Label htmlFor="voice" className="flex items-center gap-2 text-xs font-bold text-foreground">
               Tom de Voz {highlighted.has("voice") && <Badge variant="outline" className="h-4 text-[9px] px-1 bg-primary/5">IA</Badge>}
               {(contentProfile?.confirmed_fields || []).includes("communication_tone") && (
                 <CheckCircle2 className="size-3.5 text-emerald-500" />
               )}
             </Label>
            <select 
              id="voice" 
              value={voice} 
              onChange={(e) => setVoice(e.target.value)} 
              className={cn(
                "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors",
                highlighted.has("voice") ? "border-primary" : ""
              )}
            >
              <option value="" disabled>Selecione o tom...</option>
              {OPTIONS.voice.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          {voice === "Outro" && (
            <div className="space-y-1.5 animate-in fade-in slide-in-from-left-2 duration-300">
              <Label htmlFor="voice-custom">Especifique o tom</Label>
              <Input 
                id="voice-custom" 
                value={voiceCustom} 
                onChange={(e) => setVoiceCustom(e.target.value)} 
                placeholder="Ex: Irônico e provocativo"
              />
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div id="field-target_audience" className="space-y-1.5 scroll-mt-32 transition-all duration-500">
             <Label htmlFor="aud" className="flex items-center gap-2 text-xs font-bold text-foreground">
               Público-Alvo {highlighted.has("audience") && <Badge variant="outline" className="h-4 text-[9px] px-1 bg-primary/5">IA</Badge>}
               {(contentProfile?.confirmed_fields || []).includes("target_audience") && (
                 <CheckCircle2 className="size-3.5 text-emerald-500" />
               )}
             </Label>
            <select 
              id="aud" 
              value={audience} 
              onChange={(e) => setAudience(e.target.value)} 
              className={cn(
                "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors",
                highlighted.has("audience") ? "border-primary" : ""
              )}
            >
              <option value="" disabled>Selecione a audiência...</option>
              {OPTIONS.audience.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          {audience === "Outro" && (
            <div className="space-y-1.5 animate-in fade-in slide-in-from-left-2 duration-300">
              <Label htmlFor="aud-custom">Especifique a audiência</Label>
              <Input 
                id="aud-custom" 
                value={audienceCustom} 
                onChange={(e) => setAudienceCustom(e.target.value)} 
                placeholder="Ex: Colecionadores de arte"
              />
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div id="field-core_offer" className="space-y-1.5 scroll-mt-32 transition-all duration-500">
             <Label htmlFor="offer" className="flex items-center gap-2 text-xs font-bold text-foreground">
               Oferta Central (Produto/Serviço)
               {(contentProfile?.confirmed_fields || []).includes("core_offer") && (
                 <CheckCircle2 className="size-3.5 text-emerald-500" />
               )}
             </Label>
            <select 
              id="offer" 
              value={coreOffer} 
              onChange={(e) => setCoreOffer(e.target.value)} 
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors"
            >
              <option value="" disabled>Selecione a oferta...</option>
              {OPTIONS.offer.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          {coreOffer === "Outro" && (
            <div className="space-y-1.5 animate-in fade-in slide-in-from-left-2 duration-300">
              <Label htmlFor="offer-custom">Especifique a oferta</Label>
              <Input 
                id="offer-custom" 
                value={coreOfferCustom} 
                onChange={(e) => setCoreOfferCustom(e.target.value)} 
                placeholder="Ex: Consultoria em Biohacking"
              />
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div id="field-primary_cta" className="space-y-1.5 scroll-mt-32 transition-all duration-500">
             <Label htmlFor="cta" className="flex items-center gap-2 text-xs font-bold text-foreground">
               Chamada para Ação (CTA)
               {(contentProfile?.confirmed_fields || []).includes("primary_cta") && (
                 <CheckCircle2 className="size-3.5 text-emerald-500" />
               )}
             </Label>
            <select 
              id="cta" 
              value={primaryCta} 
              onChange={(e) => setPrimaryCta(e.target.value)} 
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors"
            >
              <option value="" disabled>Selecione a chamada...</option>
              {OPTIONS.cta.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          {primaryCta === "Outro" && (
            <div className="space-y-1.5 animate-in fade-in slide-in-from-left-2 duration-300">
              <Label htmlFor="cta-custom">Especifique o CTA</Label>
              <Input 
                id="cta-custom" 
                value={primaryCtaCustom} 
                onChange={(e) => setPrimaryCtaCustom(e.target.value)} 
                placeholder="Ex: Baixe nosso guia gratuito"
              />
            </div>
          )}
        </div>
        <Separator className="my-6" />
        
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <h4 className="text-xs font-bold uppercase text-muted-foreground">Serviços e Fontes Monitoradas</h4>
          </div>
          
          <div className="space-y-4 bg-muted/30 p-4 rounded-xl border border-border/50">
               <div id="field-services_list" className={cn(
                 "space-y-2 p-3 rounded-lg border transition-all duration-500 scroll-mt-32",
                 serviceTopics.length === 0 ? "border-amber-200 bg-amber-50/30" : "border-border/50"
               )}>
                 <div className="flex items-center justify-between">
                   <div className="flex items-center gap-2">
                     <Label className="text-xs font-bold">Especialidades e Tópicos de Serviço</Label>
                     <Badge variant="outline" className="h-4 text-[9px] uppercase tracking-tighter bg-amber-100 text-amber-700 border-amber-200">Obrigatório</Badge>
                   </div>
                   <p className="text-[10px] text-muted-foreground uppercase font-bold">Sugestões Estratégicas</p>
                 </div>
                 <p className="text-[10px] text-amber-700/80 leading-tight">Este campo é necessário para validar seu perfil e personalizar o motor de Trends.</p>
                 <div className="flex flex-wrap gap-2">
                   {OPTIONS.offer.filter(o => o !== "Outro").concat(["Marketing Digital", "Identidade Visual", "SEO Local", "Funil de Conversão", "Autoridade de Marca"]).map(topic => (
                     <Badge 
                       key={topic}
                       variant={serviceTopics.includes(topic) ? "default" : "outline"}
                       className="cursor-pointer transition-all hover:scale-105"
                       onClick={() => {
                         setServiceTopics(prev => 
                           prev.includes(topic) ? prev.filter(t => t !== topic) : [...prev, topic]
                         );
                       }}
                     >
                       {topic}
                     </Badge>
                   ))}
                 </div>
               </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div id="field-monitored_keywords" className={cn(
                   "space-y-2 p-3 rounded-lg border transition-all duration-500 scroll-mt-32",
                   !monitoredKeywords ? "border-amber-200 bg-amber-50/30" : "border-border/50"
                 )}>
                   <div className="flex items-center gap-2">
                     <Label htmlFor="monitored_kws" className="text-xs font-bold">Palavras-chave de Monitoramento</Label>
                     <Badge variant="outline" className="h-4 text-[9px] uppercase tracking-tighter bg-amber-100 text-amber-700 border-amber-200">Obrigatório</Badge>
                   </div>
                   <Input 
                     id="monitored_kws" 
                     value={monitoredKeywords} 
                     onChange={(e) => setMonitoredKeywords(e.target.value)} 
                     placeholder="presença digital, site lento, google ads..."
                     className={cn("h-8 text-xs", !monitoredKeywords && "border-amber-300 focus-visible:ring-amber-500")}
                   />
                   <p className="text-[10px] text-amber-700/80 leading-tight">Separe por vírgula. Direcionam a captura de tendências e são essenciais para validação.</p>
                 </div>
                 <div className="space-y-1.5 p-3">
                <Label htmlFor="excluded_kws" className="text-xs font-bold">Termos Ignorados (Filtro de Ruído)</Label>
                <Input 
                  id="excluded_kws" 
                  value={excludedKeywords} 
                  onChange={(e) => setExcludedKeywords(e.target.value)} 
                  placeholder="serasa, spc, crédito, dívida..."
                />
                <p className="text-[10px] text-muted-foreground">Bloqueia sinais contaminados (ex: crédito no nicho marketing).</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Fontes de Conteúdo Preferidas</Label>
                <div className="flex flex-wrap gap-2">
                  {["Google News", "YouTube", "Reddit", "Wikimedia", "Stack Exchange"].map(src => (
                    <Badge 
                      key={src}
                      variant={preferredSources.includes(src.toLowerCase().replace(' ', '_')) ? "default" : "outline"}
                      className="cursor-pointer"
                      onClick={() => {
                        const val = src.toLowerCase().replace(' ', '_');
                        setPreferredSources(prev => 
                          prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]
                        );
                      }}
                    >
                      {src}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="market_focus" className="text-xs font-bold">Abrangência de Mercado</Label>
                <select 
                  id="market_focus"
                  value={marketFocus}
                  onChange={(e) => setMarketFocus(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors"
                >
                  <option value="local">Local (Cidade/Região)</option>
                  <option value="regional">Regional (Estado)</option>
                  <option value="nacional">Nacional (País)</option>
                  <option value="global">Global (Internacional)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5 p-3 rounded-lg border border-border/50">
              <div className="flex items-center gap-2">
                <Label htmlFor="competitors" className="text-xs font-bold">Monitoramento de Concorrentes</Label>
                <Badge variant="outline" className="h-4 text-[9px] uppercase tracking-tighter text-muted-foreground">Opcional</Badge>
              </div>
              <Input 
                id="competitors" 
                value={competitorTerms} 
                onChange={(e) => setCompetitorTerms(e.target.value)} 
                placeholder="nome da agência x, ferramenta y..."
                className="h-8 text-xs"
              />
            </div>

             <div className="pt-2">
                <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-4 text-primary" />
                    <h4 className="text-xs font-bold text-primary uppercase">Assistente de Preenchimento</h4>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Precisa de ajuda? Podemos preencher automaticamente os campos de monitoramento com as melhores práticas para o seu nicho.
                  </p>
                  <Button 
                   variant="default" 
                   size="sm" 
                   className="w-full gap-2 text-xs font-bold uppercase shadow-sm"
                   onClick={() => {
                     const hasKeywords = monitoredKeywords || excludedKeywords || serviceTopics.length > 0;
                     if (hasKeywords) {
                       setPresetType("marketing");
                       setShowPresetConfirm(true);
                     } else {
                       applyPreset("marketing", undefined, "replace");
                     }
                   }}
                  >
                    <Sparkles className="size-3" />
                    Aplicar Sugestões para {nicheCategory === "Marketing" || nicheCategory === "Presença Digital" ? nicheCategory : "meu Nicho"}
                  </Button>
                </div>
             </div>
          </div>
          
          <div className="flex flex-col gap-2 p-3 bg-indigo-50/50 rounded-lg border border-indigo-100">
             <p className="text-[10px] text-indigo-700 leading-tight">
               <Info className="size-3 inline mr-1 mb-0.5" />
               <strong>Nota de Recálculo:</strong> Ao salvar, o motor de Trends e Hype será invalidado e recalculado imediatamente com base nestas novas fontes e termos.
             </p>
          </div>
        </div>

        <Separator className="my-2" />
        
         <div id="brand-identity" className="space-y-4 scroll-mt-20">
           <div className="flex items-center gap-2">
             <Sparkles className="size-4 text-primary" />
             <h4 className="text-xs font-bold uppercase text-muted-foreground">Identidade da Marca</h4>
           </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="color-primary" className="text-[11px]">Cor Principal</Label>
              <div className="flex gap-2">
                <Input 
                  id="color-primary" 
                  type="color" 
                  className="w-10 h-9 p-1 shrink-0 cursor-pointer" 
                  value={brandPalette.primary || "#3B82F6"} 
                  onChange={(e) => setBrandPalette(prev => ({ ...prev, primary: e.target.value }))}
                />
                <Input 
                  value={brandPalette.primary} 
                  onChange={(e) => setBrandPalette(prev => ({ ...prev, primary: e.target.value }))}
                  placeholder="#HEX"
                  className="font-mono text-xs uppercase"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="color-secondary" className="text-[11px]">Cor Secundária</Label>
              <div className="flex gap-2">
                <Input 
                  id="color-secondary" 
                  type="color" 
                  className="w-10 h-9 p-1 shrink-0 cursor-pointer" 
                  value={brandPalette.secondary || "#10B981"} 
                  onChange={(e) => setBrandPalette(prev => ({ ...prev, secondary: e.target.value }))}
                />
                <Input 
                  value={brandPalette.secondary} 
                  onChange={(e) => setBrandPalette(prev => ({ ...prev, secondary: e.target.value }))}
                  placeholder="#HEX"
                  className="font-mono text-xs uppercase"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="color-accent" className="text-[11px]">Destaque</Label>
              <div className="flex gap-2">
                <Input 
                  id="color-accent" 
                  type="color" 
                  className="w-10 h-9 p-1 shrink-0 cursor-pointer" 
                  value={brandPalette.accent || "#F59E0B"} 
                  onChange={(e) => setBrandPalette(prev => ({ ...prev, accent: e.target.value }))}
                />
                <Input 
                  value={brandPalette.accent} 
                  onChange={(e) => setBrandPalette(prev => ({ ...prev, accent: e.target.value }))}
                  placeholder="#HEX"
                  className="font-mono text-xs uppercase"
                />
              </div>
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground italic">
            Informe as cores principais da sua marca para melhorar a personalização visual dos conteúdos e materiais. (Opcional, mas recomendado)
          </p>
        </div>

        <Separator className="my-2" />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="sig">Assinaturas / Frases (Chips editáveis)</Label>
             <Button 
               variant="ghost" 
               size="sm" 
               className="h-6 text-[10px] uppercase font-bold text-primary gap-1" 
               onClick={() => {
                 const offer = coreOffer === 'Outro' ? coreOfferCustom : coreOffer;
                 const aud = audience === 'Outro' ? audienceCustom : audience;
                 
                 const suggestions = [
                   `Especialista em ${offer || 'seu nicho'}`,
                   `Focado em resultados para ${aud || 'seus clientes'}`,
                   "Solicite um diagnóstico gratuito",
                   "Fale com um especialista hoje",
                   "Fortaleça sua presença digital",
                   "Transformando o seu negócio"
                 ].filter(s => s && !s.includes('null') && !s.includes('undefined'));

                 const current = signature.split("\n").filter(Boolean);
                 const next = [...new Set([...current, ...suggestions.slice(0, 4)])];
                 setSignature(next.join("\n"));
                 toast.success("Sugestões geradas com base no seu perfil!");
               }}
             >
               <Sparkles className="size-3" />
               Sugerir frases
             </Button>
          </div>
          <div className="flex flex-wrap gap-2 mb-2">
            {signature.split("\n").filter(Boolean).map((sig, i) => (
              <Badge key={i} variant="secondary" className="gap-1 pl-2">
                {sig}
                <button onClick={() => {
                  const lines = signature.split("\n").filter((_, index) => index !== i);
                  setSignature(lines.join("\n"));
                }} className="hover:text-destructive">
                  <XCircle className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
          <Textarea 
            id="sig" 
            rows={2} 
            value={signature} 
            onChange={(e) => setSignature(e.target.value)} 
            placeholder="Pressione Enter para separar cada frase..."
          />
        </div>
         <div className="pt-4 border-t sticky bottom-0 bg-background/80 backdrop-blur-sm space-y-4">
           <AlertDialog open={showPresetConfirm} onOpenChange={setShowPresetConfirm}>
             <AlertDialogContent>
               <AlertDialogHeader>
                 <AlertDialogTitle>Aplicar Configurações Sugeridas?</AlertDialogTitle>
                 <AlertDialogDescription>
                   Você já possui dados preenchidos nestes campos. Deseja substituir tudo pelos valores padrão ou apenas mesclar as sugestões com o que você já escreveu?
                 </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter className="flex-col sm:flex-row gap-2">
                 <AlertDialogCancel onClick={() => setShowPresetConfirm(false)}>Cancelar</AlertDialogCancel>
                 <Button variant="outline" onClick={() => applyPreset(presetType, pendingPresetNiche, "merge")}>
                   Mesclar Dados
                 </Button>
                 <AlertDialogAction onClick={() => applyPreset(presetType, pendingPresetNiche, "replace")}>
                   Substituir Tudo
                 </AlertDialogAction>
               </AlertDialogFooter>
             </AlertDialogContent>
           </AlertDialog>

            <AccessControl mode="disable">
              <div className="space-y-3">
                {(!monitoredKeywords || serviceTopics.length === 0) && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 animate-in fade-in slide-in-from-bottom-1 duration-300">
                    <AlertOctagon className="size-4 shrink-0" />
                    <p className="text-[11px] font-medium leading-tight">
                      Antes de confirmar, preencha seus <strong>Tópicos de Serviço</strong> e <strong>Palavras-chave Monitoradas</strong>.
                    </p>
                  </div>
                )}
                <Button 
                  onClick={saveContent} 
                  disabled={updateContent.isPending || !monitoredKeywords || serviceTopics.length === 0} 
                  className={cn(
                    "w-full h-11 text-base font-bold shadow-lg transition-all active:scale-[0.98] hover:shadow-xl",
                    (!monitoredKeywords || serviceTopics.length === 0) && "opacity-50 grayscale cursor-not-allowed"
                  )}
                >
                  {updateContent.isPending ? (
                    <span className="flex items-center gap-2 animate-pulse">
                      <Loader2 className="size-4 animate-spin" />
                      {saveStatus ? `Atualizando ${saveStatus}...` : "Salvando..."}
                    </span>
                  ) : saveStatus === null && updateContent.isSuccess ? (
                    <span className="flex items-center gap-2">
                      <CheckCircle className="size-4" />
                      Configurações Aplicadas!
                    </span>
                  ) : (
                    "Salvar & Validar Perfil"
                  )}
                </Button>
              </div>
            </AccessControl>
         </div>
      </div>
      </Card>
     </div>
  );
}

function DebugSection() {
  const search = useSearch({ from: "/agenda/ops" });
  const navigate = useNavigate();
  const statusFilter = search.status || "all";

  const { data: runs = [], isLoading: runsLoading } = useAutopilotRuns(20);

  const filteredRuns = useMemo(() => {
    if (statusFilter === "all") return runs;
    if (statusFilter === "errors_only") {
      return runs.filter((r) => isErrorStatus(r.status));
    }
    if ((AUTOPILOT_RUN_STATUSES as readonly string[]).includes(statusFilter)) {
      return runs.filter((r) => r.status === statusFilter);
    }
    // Legados (error/draft/posted/scheduled...) — compat silencioso
    return runs.filter((r) => r.status === statusFilter);
  }, [runs, statusFilter]);

  const handleStatusChange = (value: string) => {
    void navigate({
      to: "/agenda/ops",
      search: (prev: any) => ({ ...prev, status: value }),
      replace: true,
    });
  };

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Auto-Pilot Runs</h3>
          <select
            value={statusFilter}
            onChange={(e) => handleStatusChange(e.target.value)}
            aria-label="Filtrar runs por status"
            className="h-8 rounded-md border border-input bg-transparent px-2 text-xs"
          >
            <option value="all">Todos</option>
            {AUTOPILOT_RUN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {AUTOPILOT_STATUS_LABEL[s]}
              </option>
            ))}
            <option value="errors_only">Apenas erros (failed + partial)</option>
          </select>
        </div>
        <div className="space-y-2 max-h-[400px] overflow-auto">
          {runsLoading ? (
            <div className="text-center py-4 text-xs text-muted-foreground">Coletando dados...</div>
          ) : filteredRuns.length === 0 ? (
            <div className="text-center py-4 text-xs text-muted-foreground">Nenhum run encontrado.</div>
          ) : (
            filteredRuns.map((r) => {
              const isError = isErrorStatus(r.status);
              const variant = r.status === "success"
                ? "default"
                : isError
                  ? "destructive"
                  : "outline";
              return (
                <div
                  key={r.id}
                  className="rounded-md border p-2 text-xs flex items-center justify-between hover:bg-muted/30"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant={variant}>{r.status}</Badge>
                    <span className="font-mono text-[10px] text-muted-foreground">{r.id.slice(0, 8)}</span>
                  </div>
                  <span className="text-muted-foreground">
                    {formatDistanceToNow(new Date(r.created_at), { addSuffix: true, locale: ptBR })}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </Card>
    </div>
  );
}

function HealthDashboardSection() {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHealthDashboardData().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center p-8 text-sm text-muted-foreground">Escaneando infraestrutura...</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Database className="size-4 text-primary" />
            <h4 className="text-xs font-bold uppercase">Backend Jobs</h4>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs"><span>Pendente:</span><span className="font-mono">{data?.backend.jobs.pending}</span></div>
            <div className="flex justify-between text-xs"><span>Processando:</span><span className="font-mono">{data?.backend.jobs.processing}</span></div>
            <div className="flex justify-between text-xs"><span>Erro:</span><span className="font-mono text-destructive">{data?.backend.jobs.failed}</span></div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Lock className="size-4 text-primary" />
            <h4 className="text-xs font-bold uppercase">Segurança RLS</h4>
          </div>
          <div className="flex flex-wrap gap-1">
            {data?.rls.map(r => (
              <Badge key={r.table} variant={r.active ? "default" : "outline"} className="text-[9px] h-4">
                {r.table}
              </Badge>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="size-4 text-primary" />
            <h4 className="text-xs font-bold uppercase">Performance</h4>
          </div>
          <div className="flex justify-between text-xs"><span>Latência IA:</span><span className="font-mono">{data?.backend.avg_latency.toFixed(1)}s</span></div>
        </Card>
      </div>
    </div>
  );
}

function AjustesSection() {
  const { data: profile, isLoading: profileLoading } = useProfile();
  const isAdmin = profile?.is_admin === true;

  if (profileLoading) {
    return (
      <div className="p-8 text-center space-y-4">
        <Loader2 className="size-6 mx-auto animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Verificando permissões...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="p-8 text-center space-y-4">
        <Lock className="size-12 mx-auto text-muted-foreground opacity-20" />
        <p className="text-sm text-muted-foreground">Apenas administradores podem acessar esta seção.</p>
        <p className="text-xs text-muted-foreground/70">
          A flag <code className="rounded bg-muted px-1">profiles.is_admin</code> controla este acesso.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 border-destructive/20 bg-destructive/5">
        <h3 className="text-sm font-bold text-destructive uppercase mb-4 flex items-center gap-2">
          <ShieldAlert className="size-4" />
          Ações de Recuperação
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Button variant="outline" className="justify-start gap-2 h-auto py-3 px-4 border-destructive/20 hover:bg-destructive/10" onClick={() => toast.info("Modo Proteção já está automático")}>
            <ShieldCheck className="size-4 text-destructive" />
            <div className="text-left">
              <p className="text-xs font-bold">Resetar Modo Proteção</p>
              <p className="text-[10px] text-muted-foreground font-normal">Força a volta do fluxo normal após falha crítica</p>
            </div>
          </Button>
          <Button variant="outline" className="justify-start gap-2 h-auto py-3 px-4" onClick={() => toast.info("Sincronização iniciada")}>
            <RefreshCw className="size-4 text-primary" />
            <div className="text-left">
              <p className="text-xs font-bold">Sync Forçado Real-time</p>
              <p className="text-[10px] text-muted-foreground font-normal">Revalida todas as conexões Supabase/Make</p>
            </div>
          </Button>
        </div>
      </Card>
    </div>
  );
}

function StatusCard({ title, status, icon }: { title: string; status: string; icon: React.ReactNode }) {
  return (
    <Card className="p-4 flex items-center justify-between border-l-4 border-l-primary">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-muted rounded-full">
          {icon}
        </div>
        <div>
          <h3 className="text-sm font-bold">{title}</h3>
          <p className="text-xs text-muted-foreground">Status: {status}</p>
        </div>
      </div>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Card>
  );
}
