import { supabase } from "@/integrations/supabase/client";

export interface ValidationData {
  auth: {
    status: "OK" | "Atenção" | "Crítico";
    role: string;
    session_valid: boolean;
    expiry?: string;
  };
  database: {
    status: "OK" | "Atenção" | "Crítico";
    read: string;
    write: string;
    rls: string;
    error?: string;
  };
  ia: Record<string, {
    status: "OK" | "Atenção" | "Crítico";
    error_code?: string;
    circuit?: string;
  }>;
  storage: {
    status: "OK" | "Atenção" | "Crítico";
    bucket_count: number;
    public_access: boolean;
  };
  edge: {
    status: "OK" | "Atenção" | "Crítico" | "Sem dados";
    last_activity?: string;
  };
  timestamp: string;
}

export interface E2EMetrics {
  success_rate_24h: number;
  avg_time_ms: number;
  step_failures: Record<string, number>;
  last_run?: {
    status: "OK" | "FAILED" | "PARTIAL";
    created_at: string;
    failed_step: string | null;
  };
}

export interface HealthData {
  user: {
    id: string;
    email?: string;
    role: boolean;
    last_login?: string;
  };
  backend: {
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
    errors_24h: number;
    avg_latency: number;
    recent_events: Array<{
      created_at: string;
      event_type: string;
      msg: string | null;
      err: string | null;
    }>;
    last_worker_run?: string;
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
  validation?: ValidationData;
  e2e?: E2EMetrics;
}

export async function getHealthDashboardData(): Promise<HealthData> {
  const [dashboardResponse, validationResponse, e2eResponse] = await Promise.all([
    supabase.rpc('get_system_health_dashboard'),
    supabase.rpc('validate_system_integrations'),
    supabase.rpc('get_e2e_stability_metrics')
  ]);
  
  if (dashboardResponse.error) {
    console.error("Dashboard RPC Error:", dashboardResponse.error);
    throw dashboardResponse.error;
  }

  const data = (dashboardResponse.data as unknown) as HealthData;
  if (!validationResponse.error) {
    data.validation = (validationResponse.data as unknown) as ValidationData;
  }
  if (!e2eResponse.error) {
    data.e2e = (e2eResponse.data as unknown) as E2EMetrics;
  }

  return data;
}
