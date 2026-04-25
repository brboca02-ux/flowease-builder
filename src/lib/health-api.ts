import { supabase } from "@/integrations/supabase/client";

export interface ValidationData {
  auth: {
    status: "OK" | "Atenção" | "Crítico";
    user_id: string;
    role: string;
    session_active: boolean;
  };
  database: {
    status: "OK" | "Atenção" | "Crítico";
    rls_active: boolean;
    read_permission: boolean;
    message?: string;
  };
  ia: Array<{
    provider: string;
    status: "OK" | "Atenção" | "Crítico";
    last_error?: string;
  }>;
  storage: {
    status: "OK" | "Atenção" | "Crítico";
    buckets: string[];
  };
  timestamp: string;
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
}

export async function getHealthDashboardData(): Promise<HealthData> {
  const [dashboardResponse, validationResponse] = await Promise.all([
    supabase.rpc('get_system_health_dashboard'),
    supabase.rpc('validate_system_integrations')
  ]);
  
  if (dashboardResponse.error) {
    console.error("Dashboard RPC Error:", dashboardResponse.error);
    throw dashboardResponse.error;
  }

  const data = (dashboardResponse.data as unknown) as HealthData;
  if (!validationResponse.error) {
    data.validation = (validationResponse.data as unknown) as ValidationData;
  }

  return data;
}
