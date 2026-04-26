import { supabase } from "@/integrations/supabase/client";

export type VisitorAction = 
  | "create_draft" 
  | "generate_batch" 
  | "process_job" 
  | "view_dashboard" 
  | "migration_start"
  | "migration_complete"
  | "flood_attempt"
  | "storage_upload";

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
    // Usamos getSession em vez de getUser para ser mais rápido e evitar chamadas de rede extras no login
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    
    const fingerprint = payload.fingerprint || 
      `${navigator.userAgent}-${navigator.language}-${screen.width}x${screen.height}`;

    // Tentamos logar, mas não deixamos falhas de log bloquearem a UX
    const { error } = await supabase.from("visitor_activity_logs").insert({
      session_id: userId || "",
      action: payload.action,
      resource_type: payload.resource_type,
      metadata: payload.metadata || {},
      fingerprint: fingerprint,
    });

    if (error) {
      console.warn("Log skip (policy or network):", error.message, error.details);
    }
    
    if (["create_draft", "generate_batch"].includes(payload.action)) {
      const { data: isAbusing, error: abuseError } = await supabase
        .rpc("check_visitor_abuse", { 
          p_ip: "", 
          p_fingerprint: fingerprint 
        });
      
      if (!abuseError && isAbusing) {
        console.error("Visitor abuse detected.");
      }
    }
  } catch (err) {
    // Silencioso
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
