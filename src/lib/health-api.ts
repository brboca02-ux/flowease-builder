import { supabase } from "@/integrations/supabase/client";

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
}

export async function getHealthDashboardData(): Promise<HealthData> {
  const { data, error } = await supabase.rpc('get_system_health_dashboard');
  
  if (error) {
    console.error("RPC Error:", error);
    throw error;
  }

  return (data as unknown) as HealthData;
}
