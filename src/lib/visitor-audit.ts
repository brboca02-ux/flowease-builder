import { supabase } from "@/integrations/supabase/client";

export type VisitorAction = 
  | "create_draft" 
  | "generate_batch" 
  | "process_job" 
  | "view_dashboard" 
  | "migration_start"
   | "migration_complete"
   | "flood_attempt"
   | "storage_upload"
   | "external_generation_requested";

export interface VisitorLogPayload {
  action: VisitorAction;
  resource_type?: "IA" | "batch" | "storage" | "admin" | "auth";
  metadata?: Record<string, any>;
  fingerprint?: string;
}

/**
 * Logs a visitor activity for auditing and abuse detection.
 */
export async function logVisitorActivity(payload: VisitorLogPayload) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    
    if (!userId && !payload.fingerprint) {
      console.warn("Log skip: No identity found.");
      return;
    }

    const fingerprint = payload.fingerprint || 
      `${navigator.userAgent}-${navigator.language}-${screen.width}x${screen.height}`;

    const { error } = await supabase.from("visitor_activity_logs").insert({
      session_id: userId || fingerprint, // Fallback para fingerprint se não houver sessão
      action: payload.action,
      resource_type: payload.resource_type,
      metadata: payload.metadata || {},
      fingerprint: fingerprint,
    });

    if (error) {
      // Se falhar 400/403 (provavelmente RLS ou payload), logamos localmente para debug
      console.debug("[Audit] Log falhou (esperado se não houver permissão):", error.message);
    }
    
    // Verificação de abuso simplificada
    if (["create_draft", "generate_batch", "flood_attempt"].includes(payload.action)) {
      // RPC check_visitor_abuse deve lidar com o fingerprint
    }
  } catch (err) {
    // Silencioso para não quebrar a UI
  }
}

/**
 * Helper to trigger data migration from anonymous to registered account.
 */
export async function migrateVisitorData(oldUserId: string, newUserId: string) {
  await logVisitorActivity({
    action: "migration_start",
    resource_type: "auth",
    metadata: { old_id: oldUserId, new_id: newUserId }
  });

  const { error } = await supabase.rpc("migrate_anonymous_data", {
    old_id: oldUserId,
    new_id: newUserId
  });

  if (error) {
    console.error("Migration failed:", error);
    throw error;
  }

  await logVisitorActivity({
    action: "migration_complete",
    resource_type: "auth",
    metadata: { old_id: oldUserId, new_id: newUserId }
  });
}
