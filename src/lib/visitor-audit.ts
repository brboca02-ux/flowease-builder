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
    const { data: { user } } = await supabase.auth.getUser();
    
    // Simple fingerprinting (can be improved)
    const fingerprint = payload.fingerprint || 
      `${navigator.userAgent}-${navigator.language}-${screen.width}x${screen.height}`;

    const { error } = await supabase.from("visitor_activity_logs").insert({
      session_id: user?.id,
      action: payload.action,
      resource_type: payload.resource_type,
      metadata: payload.metadata || {},
      fingerprint: fingerprint,
      // IP is handled by the database or middleware if available, 
      // but client-side we can't easily get it without an external service.
      // Supabase captures it in some logs, but here we'll rely on session/fingerprint.
    });

    if (error) {
      console.warn("Failed to log visitor activity:", error);
    }
    
    // Check for abuse if it's a critical action
    if (["create_draft", "generate_batch"].includes(payload.action)) {
      const { data: isAbusing, error: abuseError } = await supabase
        .rpc("check_visitor_abuse", { 
          p_ip: "", // We'll let the DB handle IP if possible, or omit for now
          p_fingerprint: fingerprint 
        });
      
      if (!abuseError && isAbusing) {
        console.error("Visitor abuse detected. Throttling applied.");
        // We could trigger a local UI block here
      }
    }
  } catch (err) {
    console.error("Error in logVisitorActivity:", err);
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
