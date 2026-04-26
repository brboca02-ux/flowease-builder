import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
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
  Label as LabelIcon,
  Globe,
  Plus
} from "lucide-react";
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
import { getHealthDashboardData, type HealthData } from "@/lib/health-api";
import { 
  useProfile, 
  useUpdateProfile, 
  useContentProfile, 
  useUpdateContentProfile,
} from "@/lib/agenda-api";
import { useAuth } from "@/lib/auth";

import { MakeIntegrationForm } from "@/components/agenda/MakeIntegrationForm";
import { AutoPilotConfig } from "@/components/agenda/AutoPilotConfig";
import { SiteImportDialog } from "@/components/agenda/SiteImportDialog";
import { COMMON_TIMEZONES } from "@/lib/timezone";

const opsSearchSchema = z.object({
  tab: fallback(z.enum(["overview", "setup", "make", "debug", "health", "ajustes"]), "overview").default("overview"),
});

export const Route = createFileRoute("/agenda/ops")({
  head: () => ({ meta: [{ title: "Centro Operacional — Agenda Instagram" }] }),
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as "overview" | "setup" | "make" | "debug" | "health" | "ajustes") || "overview"
    };
  },
  component: OpsPage,
});

function OpsPage() {
  const search = useSearch({ from: "/agenda/ops" });
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(search.tab);

  useEffect(() => {
    if (search.tab !== activeTab) {
      setActiveTab(search.tab);
    }
  }, [search.tab]);

  const handleTabChange = (value: string) => {
    const nextTab = value as any;
    setActiveTab(nextTab);
    void navigate({
      to: "/agenda/ops",
      search: (prev: any) => ({ ...prev, tab: nextTab }),
      replace: true,
    });
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Header Operational */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-card">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <ShieldCheck className="size-6 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Centro Operacional</h1>
            <p className="text-xs text-muted-foreground">Monitoramento, Setup e Diagnóstico em tempo real</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 text-emerald-600 rounded-full border border-emerald-200">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Sistema Online</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="h-8 gap-2">
            <RefreshCcw className="size-3" />
            <span className="text-xs">Recarregar</span>
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden p-6">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="h-full flex flex-col gap-6">
          <TabsList className="grid w-full grid-cols-6 max-w-4xl h-12">
            <TabsTrigger value="overview" className="gap-2">
              <LayoutDashboard className="size-4" />
              <span className="hidden md:inline">Visão Geral</span>
            </TabsTrigger>
            <TabsTrigger value="setup" className="gap-2">
              <Settings className="size-4" />
              <span className="hidden md:inline">Setup</span>
            </TabsTrigger>
            <TabsTrigger value="make" className="gap-2">
              <Webhook className="size-4" />
              <span className="hidden md:inline">Make/N8N</span>
            </TabsTrigger>
            <TabsTrigger value="debug" className="gap-2">
              <Bug className="size-4" />
              <span className="hidden md:inline">Debug</span>
            </TabsTrigger>
            <TabsTrigger value="health" className="gap-2">
              <Activity className="size-4" />
              <span className="hidden md:inline">Health</span>
            </TabsTrigger>
            <TabsTrigger value="ajustes" className="gap-2">
              <ShieldCheck className="size-4" />
              <span className="hidden md:inline">Ajustes</span>
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-auto min-h-0 pr-2">
            <TabsContent value="overview" className="m-0 focus-visible:ring-0 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatusCard title="Backend" status="Operacional" icon={<CheckCircle2 className="text-emerald-500" />} />
                <StatusCard title="Database & RLS" status="Protegido" icon={<ShieldCheck className="text-emerald-500" />} />
                <StatusCard title="Piloto Automático" status="Ativo" icon={<Bot className="text-blue-500" />} />
              </div>

              <Card className="p-6">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <Activity className="size-5 text-primary" />
                  Estado do Sistema
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Erros (24h)</p>
                    <p className="text-2xl font-black mt-1">0</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Latência Média</p>
                    <p className="text-2xl font-black mt-1">1.2s</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Jobs em DLQ</p>
                    <p className="text-2xl font-black mt-1">0</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Uptime</p>
                    <p className="text-2xl font-black mt-1">99.9%</p>
                  </div>
                </div>
              </Card>

              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" className="gap-2" onClick={() => {
                  const data = { timestamp: new Date().toISOString(), status: "OK", version: "1.0.5-hardening" };
                  navigator.clipboard.writeText(JSON.stringify(data, null, 2));
                  toast.success("Diagnóstico copiado para a área de transferência");
                }}>
                  <Copy className="size-3" />
                  Copiar Diagnóstico
                </Button>
                <Button size="sm" variant="outline" className="gap-2">
                  <Download className="size-3" />
                  Exportar Logs (.csv)
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="setup" className="m-0 focus-visible:ring-0">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <GeneralSettingsSection />
                  <AutoPilotConfig />
                </div>
                <ContentProfileSection />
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
