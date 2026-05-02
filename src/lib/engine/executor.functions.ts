// Server function wrappers around the executor.
// Called from the client via TanStack Start RPC.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { executeWorkflow } from "./executor";
import { ExecutionError } from "./errorCodes";
import { handleSingleQuery } from "../supabase-utils";

const ExecuteInput = z.object({
  workflowId: z.string().uuid(),
  mode: z.enum(["simulation", "production"]),
});

export const runWorkflow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ExecuteInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    try {
      const result = await executeWorkflow({
        workflowId: data.workflowId,
        userId,
        mode: data.mode,
        supabase,
        admin: supabaseAdmin,
      });
      return { ok: true as const, ...result };
    } catch (err) {
      if (err instanceof ExecutionError) {
        return {
          ok: false as const,
          errorCode: err.code,
          errorMessage: err.message,
        };
      }
      console.error("runWorkflow error:", err);
      return {
        ok: false as const,
        errorCode: "INTERNAL_ERROR" as const,
        errorMessage: (err as Error).message,
      };
    }
  });

const SaveInput = z.object({
  workflowId: z.string().uuid().optional(),
  name: z.string().min(1).max(200),
  snapshot: z.object({
    nodes: z.array(z.unknown()),
    edges: z.array(z.unknown()),
  }),
});

export const saveWorkflow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SaveInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.workflowId) {
      const { error } = await supabase
        .from("workflows")
        .update({ name: data.name, snapshot: data.snapshot as never })
        .eq("id", data.workflowId)
        .eq("user_id", userId);
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, workflowId: data.workflowId };
    }
    const query = supabase
      .from("workflows")
      .insert({
        user_id: userId,
        name: data.name,
        snapshot: data.snapshot as never,
      })
      .select("id")
      .maybeSingle();

    try {
      const created = await handleSingleQuery<any>(query, {
        table: "workflows",
        operation: "insert",
        origin: "saveWorkflow"
      });
      if (!created) throw new Error("Falha ao criar rascunho de workflow");
      return { ok: true as const, workflowId: created.id };
    } catch (err: any) {
      return { ok: false as const, error: err.message };
    }
  });
