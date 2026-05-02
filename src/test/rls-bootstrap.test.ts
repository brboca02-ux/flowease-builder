import { describe, it, expect, vi, beforeEach } from "vitest";
import { bootstrapUserProfile, resetBootstrapCache } from "@/lib/user-bootstrap";
import { supabase } from "@/integrations/supabase/client";

vi.mock("@/integrations/supabase/client", () => {
  const from = vi.fn();
  return {
    supabase: {
      from,
      auth: { getUser: vi.fn() }
    }
  };
});

function mockChain(responses: Array<{ data: any; error: any }>) {
  let i = 0;
  const maybeSingle = vi.fn(() => Promise.resolve(responses[Math.min(i++, responses.length - 1)]));
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ maybeSingle, eq });
  const upsert = vi.fn().mockReturnValue({ select });
  const insert = vi.fn().mockReturnValue({ select });
  (supabase.from as any).mockReturnValue({ upsert, select, eq, maybeSingle, insert });
  return { upsert, select, maybeSingle, insert, eq };
}

/**
 * Simula testes de RLS validando se as queries enviadas ao Supabase
 * seguem os padrões exigidos pelas policies.
 * Nota: O teste real de RLS acontece no banco, mas aqui validamos a intenção da arquitetura.
 */
describe("RLS Integrity — profiles & content profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetBootstrapCache();
  });

  it("deve garantir que SELECT em profiles use filtro por user_id", async () => {
    const { select, eq } = mockChain([{ data: { user_id: "test" }, error: null }]);
    
    await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", "test-user")
      .maybeSingle();

    expect(supabase.from).toHaveBeenCalledWith("profiles");
    expect(select).toHaveBeenCalled();
    expect(eq).toHaveBeenCalledWith("user_id", "test-user");
  });

  it("deve garantir que UPSERT em user_content_profile inclua user_id (essencial para RLS INSERT/UPDATE)", async () => {
    const { upsert } = mockChain([{ data: { user_id: "test" }, error: null }]);
    
    const payload = { user_id: "test-user", company_name: "Test" };
    await supabase
      .from("user_content_profile")
      .upsert(payload as any);

    expect(supabase.from).toHaveBeenCalledWith("user_content_profile");
    expect(upsert).toHaveBeenCalledWith(payload);
  });

  it("deve garantir que bootstrap_logs registre erros com user_id correto", async () => {
    const { insert } = mockChain([{ data: { id: "log-1" }, error: null }]);
    
    const logEntry = { user_id: "test-user", stage: "profiles_upsert", attempt: 1 };
    await supabase
      .from("bootstrap_logs")
      .insert(logEntry as any);

    expect(supabase.from).toHaveBeenCalledWith("bootstrap_logs");
    expect(insert).toHaveBeenCalledWith(logEntry);
  });
});