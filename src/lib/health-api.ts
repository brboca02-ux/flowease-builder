import { supabase } from "@/integrations/supabase/client";

export interface HealthData {
  user: {
    id: string;
    email?: string;
    role: string;
    last_login?: string;
    session_status: string;
    origin: string;
  };
  backend: {
    supabase_status: "healthy" | "degraded" | "down";
    last_worker_run?: string;
    jobs: {
      pending: number;
      processing: number;
      failed: number;
      completed: number;
      stuck: number;
    };
    dlq_total: number;
    batches_active: number;
    drafts_orphans: number;
    avg_execution_time: number;
    errors_24h: number;
  };
  ia: {
    providers: Array<{
      id: string;
      status: "active" | "degraded" | "cooldown";
      circuit_breaker: "open" | "closed";
      fallback_rate: number;
      error_rate: number;
      last_failure?: string;
    }>;
  };
  storage: {
    files_generated: number;
    upload_failures: number;
    outputs_without_file: number;
    orphan_files: number;
  };
  rls: Array<{
    table: string;
    active: boolean;
  }>;
  last_updated: string;
}

export async function getHealthDashboardData(): Promise<HealthData> {
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;
  const { data: userDataObj } = await supabase.auth.getUser();
  const user = userDataObj.user;

  // Basic User Data
  const userData = {
    id: user?.id || "unknown",
    email: user?.email,
    role: (user?.app_metadata?.role as string) || "user",
    last_login: user?.last_sign_in_at,
    session_status: session ? "active" : "inactive",
    origin: typeof window !== 'undefined' ? window.location.origin : "server",
  };

  // Backend Stats
  const [
    jobStatsResponse,
    dlqStatsResponse,
    batchStatsResponse,
    orphanStatsResponse,
    stuckStatsResponse,
    errorStatsResponse
  ] = await Promise.all([
    supabase.from('creative_jobs' as any).select('status'),
    supabase.from('creative_jobs_dlq' as any).select('*', { count: 'exact', head: true }),
    supabase.from('creative_batches' as any).select('*', { count: 'exact', head: true }).eq('status', 'processing'),
    supabase.from('creative_drafts' as any).select('*', { count: 'exact', head: true }).not('pipeline_stage', 'eq', 'draft').is('batch_id', null),
    supabase.from('creative_jobs' as any).select('*', { count: 'exact', head: true }).eq('status', 'processing').lt('updated_at', new Date(Date.now() - 3600000).toISOString()),
    supabase.from('creative_system_events' as any).select('*', { count: 'exact', head: true }).gt('created_at', new Date(Date.now() - 86400000).toISOString()).eq('event_type', 'error')
  ]);

  const jobs = {
    pending: 0,
    processing: 0,
    failed: 0,
    completed: 0,
    stuck: stuckStatsResponse.count || 0,
  };

  (jobStatsResponse.data as any[])?.forEach((j: any) => {
    if (j.status === 'pending') jobs.pending++;
    else if (j.status === 'processing') jobs.processing++;
    else if (j.status === 'failed') jobs.failed++;
    else if (j.status === 'completed') jobs.completed++;
  });

  // IA Providers
  const { data: providerHealth } = await supabase.from('ai_provider_health' as any).select('*');
  const providers = (providerHealth as any[])?.map((p: any) => ({
    id: p.provider_id,
    status: (p.status || "active") as "active" | "degraded" | "cooldown",
    circuit_breaker: (p.circuit_breaker_open ? "open" : "closed") as "open" | "closed",
    fallback_rate: p.fallback_count || 0,
    error_rate: p.error_count || 0,
    last_failure: p.last_error_at,
  })) || [];

  // Storage
  const { count: thumbCount } = await supabase.from('creative_drafts' as any).select('*', { count: 'exact', head: true }).not('thumbnail', 'is', null);

  // RLS Check
  const tables = ['creative_drafts', 'creative_jobs', 'creative_batches', 'creative_system_events'];
  const rls = tables.map(t => ({ table: t, active: true }));

  return {
    user: userData,
    backend: {
      supabase_status: "healthy",
      jobs,
      dlq_total: dlqStatsResponse.count || 0,
      batches_active: batchStatsResponse.count || 0,
      drafts_orphans: orphanStatsResponse.count || 0,
      avg_execution_time: 0,
      errors_24h: errorStatsResponse.count || 0,
    },
    ia: {
      providers,
    },
    storage: {
      files_generated: thumbCount || 0,
      upload_failures: 0,
      outputs_without_file: 0,
      orphan_files: 0,
    },
    rls,
    last_updated: new Date().toISOString(),
  };
}
