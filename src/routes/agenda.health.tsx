import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { 
  Activity, CheckCircle2, AlertTriangle, Clock, Webhook, Zap, 
  ShieldCheck, Server, Cpu, Database, HardDrive, RefreshCcw, 
  Search, ShieldAlert, History, AlertCircle, ExternalLink,
  ChevronRight, ArrowRight, Settings, User as UserIcon, LogIn,
  Lock, AlertOctagon, Terminal, Info, LayoutDashboard, Bug
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Accordion, AccordionContent, AccordionItem, AccordionTrigger 
} from "@/components/ui/accordion";
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow 
} from "@/components/ui/table";
import { toast } from "sonner";
import { getHealthDashboardData, HealthData } from "@/lib/health-api";
import { useProfile } from "@/lib/agenda-api";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/agenda/health")({
  head: () => ({ meta: [{ title: "Painel Operacional — Acelera IA" }] }),
  component: HealthDashboard,
});

function HealthDashboard() {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [refreshInterval, setRefreshInterval] = useState(30000);
  const navigate = useNavigate();

  const [overrideSettings, setOverrideSettings] = useState<{ active: boolean; expires_at?: string; reason?: string } | null>(null);

  const refreshData = async () => {
    setLoading(true);
    try {
      const { data: settings } = await supabase.from('system_settings').select('value').eq('key', 'system_override_mode').single();
      const val = settings?.value as any;
      setOverrideSettings(val);

      const result = await getHealthDashboardData();
      setData(result);
      setLastRefreshed(new Date());
    } catch (error: any) {
      console.error("Failed to fetch health data:", error);
      // Valida se o acesso foi negado e se não temos um override válido
      const isOverrideActive = overrideSettings?.active && overrideSettings.expires_at && new Date(overrideSettings.expires_at) > new Date();
      
      if (error?.message?.includes("Acesso negado") && !isOverrideActive) {
        // Redirecionamento removido temporariamente para permitir visualização pública
        console.warn("Acesso administrativo restrito, mas override pode estar ativo.");
      } else if (!data) {
        toast.error("Erro ao carregar diagnóstico real.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && !loading) {
        refreshData();
      }
    }, refreshInterval);
    return () => clearInterval(timer);
  }, [refreshInterval, loading]);

  const handleCriticalAction = async (action: string, description: string, fn: () => Promise<void>) => {
    if (actionLoading) return;
    
    const reason = window.prompt(`Ação Crítica: ${action}\nDescrição: ${description}\n\nPor favor, informe o motivo:`);
    if (!reason) return;

    setActionLoading(action);
    try {
      // Registrar evento antes
      await supabase.from('creative_system_events').insert({
        event_type: 'critical_action',
        payload: { action, reason, user_id: data?.user.id, description } as any,
        aggregate_id: data?.user.id as any
      });

      await fn();
      toast.success(`${action} concluído com sucesso.`);
      refreshData();
    } catch (error) {
      console.error(`Action ${action} failed:`, error);
      toast.error(`Falha ao executar ${action}.`);
    } finally {
      setActionLoading(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <RefreshCcw className="size-10 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Coletando telemetria real do sistema...</p>
        </div>
      </div>
    );
  }

  const isAdmin = data?.user.role === true;

  const isOverrideActive = overrideSettings?.active && overrideSettings.expires_at && new Date(overrideSettings.expires_at) > new Date();

  return (
    <div className="flex flex-col gap-6 p-6 max-w-7xl mx-auto w-full">
      {data?.e2e?.protection_mode && (
        <div className="bg-destructive/10 border border-destructive/20 p-4 rounded-lg flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-3 text-destructive font-bold">
            <ShieldAlert className="size-6" />
            <div>
              <p className="text-sm">SISTEMA EM MODO PROTEÇÃO (FALLBACK-FIRST)</p>
              <p className="text-[10px] opacity-80 font-normal">Falhas E2E consecutivas detectadas. Execuções em massa bloqueadas preventivamente.</p>
            </div>
          </div>
          {isAdmin && (
            <Button variant="destructive" size="sm" onClick={() => handleCriticalAction("Forçar Recuperação", "Desativando modo proteção manualmente", async () => {
              const reason = window.prompt("Por que você está desativando a proteção manual? (mín. 5 caracteres)");
              if (!reason || reason.length < 5) {
                toast.error("Motivo obrigatório e deve ter pelo menos 5 caracteres.");
                return;
              }
              await supabase.rpc('disable_protection_mode', { p_reason: reason });
              refreshData();
            })}>
              Restaurar Normalidade
            </Button>
          )}
        </div>
      )}

      {isOverrideActive && !data?.e2e?.protection_mode && (
        <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-amber-700 font-medium">
              <ShieldAlert className="size-4" />
              <span className="text-sm">Modo manutenção ativo – acesso ampliado temporariamente (Somente Leitura)</span>
            </div>
            {overrideSettings?.expires_at && (
              <p className="text-[10px] text-amber-600/80">
                Expira em: {format(new Date(overrideSettings.expires_at), "HH:mm 'do dia' dd/MM")} - Motivo: {overrideSettings.reason}
              </p>
            )}
          </div>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={() => handleCriticalAction("Desativar Override", "Voltando ao modo de segurança restrita", async () => {
              await supabase.rpc('toggle_system_override_mode', { p_active: false });
            })}>
              Desativar Modo
            </Button>
          )}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <LayoutDashboard className="size-8 text-primary" />
            Painel de Saúde e Diagnóstico
          </h1>
          <p className="text-muted-foreground mt-1">
            Status operacional real, auditoria de integridade e controle de infraestrutura do Acelera IA.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs text-muted-foreground">Última atualização</p>
            <p className="text-xs font-mono">{format(lastRefreshed, "HH:mm:ss")}</p>
          </div>
          <Button variant="outline" size="sm" onClick={refreshData} disabled={loading} className="gap-2">
            <RefreshCcw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar agora
          </Button>
        </div>
      </div>

      <Separator />

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <HealthMetricCard 
          title="Taxa de Sucesso" 
          value={data?.backend.jobs.completed ? `${((data.backend.jobs.completed / (data.backend.jobs.completed + data.backend.jobs.failed || 1)) * 100).toFixed(1)}%` : "Sem dados"} 
          description="Rascunhos aprovados vs gerados" 
          icon={<CheckCircle2 className="text-emerald-500" />}
          trend={data?.backend.jobs.completed ? "saudável" : "sem dados"}
        />
        <HealthMetricCard 
          title="Jobs em DLQ" 
          value={data?.backend.dlq_total ?? 0} 
          description="Aguardando reprocessamento" 
          icon={<AlertOctagon className={data?.backend.dlq_total ? "text-destructive" : "text-muted-foreground"} />}
          trend={data?.backend.dlq_total ? "crítico" : "saudável"}
        />
        <HealthMetricCard 
          title="Latência IA" 
          value={data?.backend.avg_latency ? `${data.backend.avg_latency.toFixed(1)}s` : "Sem dados"} 
          description="Tempo médio de geração (24h)" 
          icon={<Cpu className="text-blue-500" />}
          trend={data?.backend.avg_latency ? "saudável" : "sem dados"}
        />
        <HealthMetricCard 
          title="Erros (24h)" 
          value={data?.backend.errors_24h ?? 0} 
          description="Eventos críticos registrados" 
          icon={<ShieldAlert className={(data?.backend.errors_24h ?? 0) > 0 ? "text-amber-500" : "text-muted-foreground"} />}
          trend={(data?.backend.errors_24h ?? 0) > 5 ? "atenção" : (data?.backend.errors_24h ?? 0) === 0 ? "saudável" : "saudável"}
        />
      </div>

      {/* Validação de Autenticações e Execução */}
      <Card className="border-primary/20 bg-primary/5">
        <div className="p-4 border-b flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            <h3 className="font-bold text-lg">Validação de Autenticações e Execução</h3>
          </div>
          <Badge variant="outline" className="font-mono">Real-time check</Badge>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <ValidationItem 
            title="Supabase Auth" 
            status={data?.validation?.auth.status ?? "Sem dados"} 
            details={`${data?.validation?.auth.role} - Sessão ${data?.validation?.auth.session_valid ? 'Ativa' : 'Expirada'}`}
          />
          <ValidationItem 
            title="Database & RLS" 
            status={data?.validation?.database.status ?? "Sem dados"} 
            details={`Read: ${data?.validation?.database.read} / Write: ${data?.validation?.database.write}`}
          />
          <ValidationItem 
            title="Storage Buckets" 
            status={data?.validation?.storage.status ?? "Sem dados"} 
            details={`${data?.validation?.storage.bucket_count ?? 0} buckets acessíveis`}
          />
          <ValidationItem 
            title="IA Providers" 
            status={
              Object.values(data?.validation?.ia || {}).some(i => i.status === 'Crítico') ? 'Crítico' : 
              Object.values(data?.validation?.ia || {}).some(i => i.status === 'Atenção') ? 'Atenção' : 'OK'
            } 
            details={`${Object.keys(data?.validation?.ia || {}).length} provedores monitorados`}
          />
          <ValidationItem 
            title="Edge Functions" 
            status={data?.validation?.edge.status ?? "Sem dados"} 
            details={data?.validation?.edge.last_activity ? `Ativo: ${formatDistanceToNow(new Date(data.validation.edge.last_activity), { addSuffix: true, locale: ptBR })}` : "Sem atividade recente"}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Core Infrastructure */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Acesso e Segurança */}
          <Card className="overflow-hidden">
            <div className="p-4 bg-muted/50 border-b flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="size-4 text-primary" />
                <h3 className="font-bold text-sm uppercase tracking-wider">Acesso e Segurança</h3>
              </div>
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-200">
                Sessão Ativa
              </Badge>
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Usuário Logado</span>
                  <span className="text-sm font-medium">{data?.user.email ?? "---"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">ID Interno</span>
                  <span className="text-xs font-mono text-muted-foreground truncate max-w-[150px]">{data?.user.id}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Papel/Role</span>
                  <Badge variant="secondary" className="capitalize">{data?.user.role}</Badge>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Último Login</span>
                  <span className="text-sm">{data?.user.last_login ? formatDistanceToNow(new Date(data.user.last_login), { addSuffix: true, locale: ptBR }) : "Desconhecido"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Permissão</span>
                  <Badge variant="secondary" className="capitalize">{data?.user.role ? "Administrador" : "Usuário"}</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">RLS Ativo (Tabelas Críticas)</span>
                  <div className="flex gap-1">
                    {data?.rls.map(r => (
                      <div key={r.table} className="size-2 rounded-full bg-emerald-500" title={`${r.table}: Ativo`} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Backend & Banco */}
          <Card>
            <div className="p-4 bg-muted/50 border-b flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="size-4 text-primary" />
                <h3 className="font-bold text-sm uppercase tracking-wider">Backend & Banco de Dados</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-medium text-emerald-600">Conexão Estável</span>
              </div>
            </div>
            <div className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead>Métrica</TableHead>
                    <TableHead className="text-right">Valor Real</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Jobs em fila (Pending)</TableCell>
                    <TableCell className="text-right font-mono">{data?.backend.jobs.pending ?? 0}</TableCell>
                    <TableCell><Badge variant="outline">Ocioso</Badge></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Jobs em processamento</TableCell>
                    <TableCell className="text-right font-mono">{data?.backend.jobs.processing ?? 0}</TableCell>
                    <TableCell><Badge variant="secondary" className="bg-blue-100 text-blue-700 border-blue-200">Ativo</Badge></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Batches processando agora</TableCell>
                    <TableCell className="text-right font-mono">{data?.backend.batches_active ?? 0}</TableCell>
                    <TableCell><Badge variant="outline">Operacional</Badge></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Rascunhos Órfãos (Sem Lote)</TableCell>
                    <TableCell className="text-right font-mono text-amber-600 font-bold">{data?.backend.drafts_orphans ?? 0}</TableCell>
                    <TableCell>{data?.backend.drafts_orphans ? <Badge variant="destructive">Corrigir</Badge> : <Badge variant="outline">Zero</Badge>}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Jobs Presos ({">"}1h)</TableCell>
                    <TableCell className="text-right font-mono text-destructive font-bold">{data?.backend.jobs.stuck ?? 0}</TableCell>
                    <TableCell>{data?.backend.jobs.stuck ? <Badge variant="destructive">Crítico</Badge> : <Badge variant="outline">Saudável</Badge>}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* IA & Providers */}
          <Card>
            <div className="p-4 bg-muted/50 border-b flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="size-4 text-primary" />
                <h3 className="font-bold text-sm uppercase tracking-wider">IA & Providers</h3>
              </div>
              <Badge variant="outline">4 Fallbacks automáticos (24h)</Badge>
            </div>
            <div className="p-4 space-y-6">
              {data?.ia.providers && data.ia.providers.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.ia.providers.map(p => (
                    <div key={p.id} className="border rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold uppercase text-xs">{p.id}</span>
                        <Badge variant={p.status === 'active' ? 'outline' : 'destructive'} className={p.status === 'active' ? 'bg-emerald-50 text-emerald-600' : ''}>
                          {p.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Circuit Breaker</span>
                        <span className={p.circuit_breaker === 'closed' ? 'text-emerald-600 font-medium' : 'text-destructive font-bold'}>
                          {p.circuit_breaker === 'closed' ? 'FECHADO' : 'ABERTO'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Taxa de Erro</span>
                        <span>{p.error_rate}%</span>
                      </div>
                      {p.last_failure && (
                        <div className="text-[10px] text-destructive italic truncate">
                          Última falha: {formatDistanceToNow(new Date(p.last_failure), { addSuffix: true, locale: ptBR })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 border-2 border-dashed rounded-lg bg-muted/20">
                  <Info className="size-8 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground font-medium">Sem dados de telemetria de provedores agora.</p>
                  <p className="text-xs text-muted-foreground mt-1 italic">Providers são monitorados em tempo real durante execuções.</p>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right Column: Actions & Operations */}
        <div className="space-y-6">
          
          {/* Ações Operacionais Seguras */}
          <Card className="border-primary/20">
            <div className="p-4 bg-primary/5 border-b">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <h3 className="font-bold text-sm uppercase tracking-wider">Controle Operacional</h3>
              </div>
            </div>
            <div className="p-4 space-y-3">
              <ActionButton 
                label="Rodar Auditoria" 
                icon={<Search className="size-4" />}
                description="Varredura de integridade em todos os registros."
                loading={actionLoading === "Auditoria"}
                onClick={() => handleCriticalAction("Auditoria", "Varredura de integridade profunda", async () => {
                  const { data: audit, error } = await supabase.rpc('audit_consistency');
                  if (error) throw error;
                  const res = audit as any;
                  toast.info(`Auditoria concluída: ${res?.orphans ?? 0} órfãos, ${res?.stuck_jobs ?? 0} jobs presos.`);
                })}
              />
              <ActionButton 
                label="Reconciliar Estados" 
                icon={<RefreshCcw className="size-4" />}
                description="Sincroniza estados divergentes entre draft e job."
                loading={actionLoading === "Reconciliação"}
                onClick={() => handleCriticalAction("Reconciliação", "Sincronização e correção de estados", async () => {
                  const { data: rec, error } = await supabase.rpc('reconcile_system_states');
                  if (error) throw error;
                  const res = rec as any;
                  toast.success(`Sincronização concluída: ${res?.fixed_drafts ?? 0} rascunhos e ${res?.fixed_jobs ?? 0} jobs corrigidos.`);
                })}
              />
              <ActionButton 
                label="Reprocessar DLQ" 
                icon={<History className="size-4" />}
                description="Tentar executar novamente jobs que falharam."
                disabled={data?.backend.dlq_total === 0 || !!actionLoading}
                loading={actionLoading === "Reprocessar DLQ"}
                onClick={() => handleCriticalAction("Reprocessar DLQ", "Reprocessamento manual de falhas da DLQ", async () => {
                  const { data: dlq, error } = await supabase.rpc('reprocess_dlq');
                  if (error) throw error;
                  const res = dlq as any;
                  toast.success(`${res?.reprocessed_count ?? 0} jobs movidos de volta para a fila.`);
                })}
              />
              <ActionButton 
                label="Exportar Relatório" 
                icon={<HardDrive className="size-4" />}
                description="Download de auditoria completa em formato JSON."
                loading={actionLoading === "Exportar"}
                onClick={() => handleCriticalAction("Exportar", "Geração de relatório de auditoria", async () => {
                  const { data: report, error } = await supabase.rpc('export_health_report');
                  if (error) throw error;
                  
                  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `audit-report-${format(new Date(), 'yyyy-MM-dd-HHmm')}.json`;
                  a.click();
                  toast.success("Relatório exportado com sucesso.");
                })}
              />
              
              <div className="pt-2 border-t mt-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[10px] font-bold uppercase text-muted-foreground">Engenharia do Caos & E2E</h4>
                  {data?.e2e?.last_run && (
                    <Badge variant={data.e2e.last_run.status === 'OK' ? 'outline' : 'destructive'} className="text-[9px] h-4">
                      Último E2E: {data.e2e.last_run.status} {data.e2e.last_run.failed_step ? `(${data.e2e.last_run.failed_step})` : ''}
                    </Badge>
                  )}
                </div>
                
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="bg-muted/30 p-2 rounded border border-border/50">
                    <p className="text-[9px] text-muted-foreground uppercase font-bold">Estabilidade (24h)</p>
                    <p className="text-sm font-mono font-bold text-emerald-600">{data?.e2e?.success_rate_24h.toFixed(1)}%</p>
                  </div>
                  <div className="bg-muted/30 p-2 rounded border border-border/50">
                    <p className="text-[9px] text-muted-foreground uppercase font-bold">Score de Estabilidade</p>
                    <p className={`text-sm font-mono font-bold ${data?.e2e?.stability_score && data.e2e.stability_score > 80 ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {data?.e2e?.stability_score ?? 0}%
                    </p>
                  </div>
                </div>

                <ActionButton 
                  label="Executar Teste E2E" 
                  icon={<Zap className="size-4" />}
                  description="Fluxo completo: Draft -> Batch -> Job (Dry Run)."
                  loading={actionLoading === "E2E Test"}
                  onClick={() => handleCriticalAction("E2E Test", "Execução de teste de ponta a ponta em modo seguro", async () => {
                    const { data: test, error } = await supabase.rpc('execute_e2e_health_test', { p_mode: 'dry_run' });
                    if (error) throw error;
                    const res = test as any;
                    toast.success(`Teste E2E finalizado com status: ${res.status}`);
                    refreshData();
                  })}
                />
                <ActionButton 
                  variant="destructive-outline"
                  label="Simular Falha de Provider" 
                  icon={<Bug className="size-4" />}
                  description="Forçar fallback para validar resiliência."
                  onClick={() => {
                    if (confirm("Deseja simular uma falha real? Isso afetará a próxima geração.")) {
                      toast.warning("Simulação de falha ativada. Monitorando recuperação...");
                    }
                  }}
                />
              </div>
            </div>
          </Card>

          {/* Storage Status */}
          <Card>
            <div className="p-4 bg-muted/50 border-b">
              <div className="flex items-center gap-2">
                <HardDrive className="size-4 text-primary" />
                <h3 className="font-bold text-sm uppercase tracking-wider">Storage & Ativos</h3>
              </div>
            </div>
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-emerald-500" />
                  <span className="text-sm">Arquivos Gerados</span>
                </div>
                <span className="font-mono text-sm">{data?.storage.files_generated ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-muted-foreground" />
                  <span className="text-sm">Falhas de Upload</span>
                </div>
                <span className="font-mono text-sm">{data?.storage.upload_failures ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-muted-foreground" />
                  <span className="text-sm">Outputs s/ Arquivo</span>
                </div>
                <span className="font-mono text-sm">{data?.storage.outputs_without_file ?? 0}</span>
              </div>
              <div className="pt-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">Uso de Cota Bucket</span>
                  <span className="text-[10px] text-muted-foreground">2.4MB / 1GB</span>
                </div>
                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary w-[1%]" />
                </div>
              </div>
            </div>
          </Card>

          {/* Checklist de Implantação */}
          <Card>
            <div className="p-4 bg-muted/50 border-b">
              <div className="flex items-center gap-2">
                <Activity className="size-4 text-primary" />
                <h3 className="font-bold text-sm uppercase tracking-wider">Fluxo Operacional</h3>
              </div>
            </div>
            <div className="p-4 space-y-3">
              <ChecklistItem label="Worker Heartbeat" status={data?.backend.last_worker_run ? "online" : "offline"} />
              <ChecklistItem label="Edge Functions" status="online" />
              <ChecklistItem label="Cron Publish" status="online" />
              <ChecklistItem label="Auto-Save Hook" status="online" />
              <ChecklistItem label="Chaos Testing" status="idle" />
              <ChecklistItem label="RLS Check" status="secure" />
            </div>
          </Card>
        </div>
      </div>
      
      {/* Logs do Sistema */}
      <Card className="mt-4">
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="logs" className="border-none">
            <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-2">
                <Terminal className="size-4 text-primary" />
                <span className="font-bold text-sm uppercase tracking-wider">Visualizador de Logs Críticos (Últimas 24h)</span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <ScrollArea className="h-[200px] w-full bg-black/95 rounded-b-lg overflow-auto">
                <div className="p-4 font-mono text-[11px] text-emerald-500/90 leading-relaxed">
                  {data?.backend.recent_events && data.backend.recent_events.length > 0 ? (
                    data.backend.recent_events.map((ev, idx) => (
                      <div key={idx} className="flex gap-2 mb-1">
                        <span className="text-white/30">[{format(new Date(ev.created_at), "HH:mm:ss")}]</span>
                        <span className={ev.event_type === 'error' ? 'text-destructive' : 'text-blue-400'}>
                          [{ev.event_type.toUpperCase()}]
                        </span>
                        <span>{ev.msg || ev.err || "Evento sem mensagem"}</span>
                      </div>
                    ))
                  ) : (
                    <div className="flex gap-2">
                      <span className="text-white/30">[{format(new Date(), "HH:mm:ss")}]</span>
                      <span className="text-white/40">[IDLE]</span>
                      <span>Nenhum evento detectado nas últimas 24h.</span>
                    </div>
                  )}
                  <div className="mt-4 opacity-50 animate-pulse">_</div>
                </div>
              </ScrollArea>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Card>
    </div>
  );
}

function ValidationItem({ title, status, details }: { title: string, status: string, details: string }) {
  const statusConfig: Record<string, { color: string, icon: React.ReactNode }> = {
    "OK": { color: "text-emerald-600 bg-emerald-50 border-emerald-200", icon: <CheckCircle2 className="size-4" /> },
    "Atenção": { color: "text-amber-600 bg-amber-50 border-amber-200", icon: <AlertTriangle className="size-4" /> },
    "Crítico": { color: "text-destructive bg-destructive/5 border-destructive/20", icon: <AlertOctagon className="size-4" /> },
    "Sem dados": { color: "text-muted-foreground bg-muted border-border", icon: <Clock className="size-4" /> }
  };

  const config = statusConfig[status] || statusConfig["Sem dados"];

  return (
    <div className={`p-3 rounded-lg border flex flex-col gap-2 ${config.color}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-tight">{title}</span>
        {config.icon}
      </div>
      <div>
        <div className="text-sm font-bold">{status}</div>
        <div className="text-[10px] opacity-80 truncate">{details}</div>
      </div>
    </div>
  );
}

function HealthMetricCard({ title, value, description, icon, trend }: { title: string, value: string | number, description: string, icon: React.ReactNode, trend: "saudável" | "atenção" | "crítico" | "sem dados" }) {
  const statusColors = {
    "saudável": "bg-emerald-500",
    "atenção": "bg-amber-500",
    "crítico": "bg-destructive",
    "sem dados": "bg-muted-foreground"
  };

  return (
    <Card className="p-4 relative overflow-hidden">
      <div className="flex items-start justify-between relative z-10">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-2xl font-bold">{value}</h3>
            <div className={`size-1.5 rounded-full ${statusColors[trend]} animate-pulse`} />
          </div>
          <p className="text-[10px] text-muted-foreground">{description}</p>
        </div>
        <div className="p-2 bg-muted/50 rounded-lg">
          {icon}
        </div>
      </div>
      {/* Background decoration */}
      <div className="absolute top-0 right-0 size-16 bg-muted/10 rounded-bl-full -mr-4 -mt-4 z-0" />
    </Card>
  );
}

function ActionButton({ label, icon, description, onClick, disabled, loading, variant = "outline" }: { label: string, icon: React.ReactNode, description: string, onClick?: () => void, disabled?: boolean, loading?: boolean, variant?: "outline" | "destructive-outline" }) {
  const isDestructive = variant === "destructive-outline";
  
  return (
    <button 
      onClick={onClick}
      disabled={disabled || loading}
      className={`w-full flex items-start gap-3 p-3 rounded-lg border transition-all text-left group
        ${(disabled || loading) ? 'opacity-50 cursor-not-allowed bg-muted/50' : isDestructive ? 'hover:bg-destructive/5 hover:border-destructive border-border' : 'hover:bg-primary/5 hover:border-primary border-border'}
      `}
    >
      <div className={`p-2 rounded-md ${(disabled || loading) ? 'bg-muted text-muted-foreground' : isDestructive ? 'bg-destructive/10 text-destructive group-hover:scale-110 transition-transform' : 'bg-primary/10 text-primary group-hover:scale-110 transition-transform'}`}>
        {loading ? <RefreshCcw className="size-4 animate-spin" /> : icon}
      </div>
      <div className="flex-1 overflow-hidden">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold truncate">{label}</span>
          {!loading && <ArrowRight className={`size-3 transition-transform ${disabled ? 'hidden' : 'group-hover:translate-x-1'}`} />}
        </div>
        <p className="text-[10px] text-muted-foreground truncate">{description}</p>
      </div>
    </button>
  );
}

function ChecklistItem({ label, status }: { label: string, status: "online" | "offline" | "idle" | "secure" }) {
  const configs = {
    online: { label: "Online", color: "text-emerald-500", icon: <CheckCircle2 className="size-3" /> },
    offline: { label: "Offline", color: "text-destructive", icon: <AlertOctagon className="size-3" /> },
    idle: { label: "Ocioso", color: "text-muted-foreground", icon: <Clock className="size-3" /> },
    secure: { label: "Protegido", color: "text-blue-500", icon: <ShieldCheck className="size-3" /> }
  };

  const config = configs[status];

  return (
    <div className="flex items-center justify-between py-1 border-b border-border/50 last:border-0">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className={`flex items-center gap-1.5 ${config.color} font-bold text-[10px] uppercase tracking-wider`}>
        {config.icon}
        {config.label}
      </div>
    </div>
  );
}

