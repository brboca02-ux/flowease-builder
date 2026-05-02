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
  (supabase.from as any).mockReturnValue({ upsert, select, eq, maybeSingle });
  return { upsert, select, maybeSingle };
}

const baseUser = {
  id: "user-e2e",
  email: "user@test.com",
  user_metadata: { full_name: "User E2E" }
} as any;

describe("Bootstrap E2E — primeiro acesso", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetBootstrapCache();
  });

  it("signup: cria profiles + user_content_profile", async () => {
    mockChain([
      { data: { user_id: "user-e2e", display_name: "User E2E" }, error: null },
      { data: { user_id: "user-e2e", profile_completeness: 20 }, error: null }
    ]);
    const r = await bootstrapUserProfile(baseUser);
    expect(r.success).toBe(true);
    expect(supabase.from).toHaveBeenCalledWith("profiles");
    expect(supabase.from).toHaveBeenCalledWith("user_content_profile");
  });

  it("login normal: idempotente — segunda chamada na mesma sessão é cache hit", async () => {
    mockChain([
      { data: { user_id: "user-e2e" }, error: null },
      { data: { user_id: "user-e2e" }, error: null }
    ]);
    await bootstrapUserProfile(baseUser);
    const callsBefore = (supabase.from as any).mock.calls.length;
    const r2 = await bootstrapUserProfile(baseUser);
    expect(r2.success).toBe(true);
    expect((supabase.from as any).mock.calls.length).toBe(callsBefore); // não chamou de novo
  });

  it("login social: aceita user sem full_name (fallback no email)", async () => {
    mockChain([
      { data: { user_id: "social-1" }, error: null },
      { data: { user_id: "social-1" }, error: null }
    ]);
    const r = await bootstrapUserProfile({ id: "social-1", email: "g@x.com", user_metadata: {} } as any);
    expect(r.success).toBe(true);
  });

  it("reentrada com sessão persistida: cache evita re-bootstrap", async () => {
    mockChain([
      { data: { user_id: "user-e2e" }, error: null },
      { data: { user_id: "user-e2e" }, error: null }
    ]);
    await bootstrapUserProfile(baseUser);
    const r = await bootstrapUserProfile(baseUser);
    expect(r.success).toBe(true);
  });

  it("múltiplos triggers concorrentes: dedupe via Promise em-flight", async () => {
    mockChain([
      { data: { user_id: "concurrent" }, error: null },
      { data: { user_id: "concurrent" }, error: null }
    ]);
    const u = { ...baseUser, id: "concurrent" };
    const [a, b, c] = await Promise.all([
      bootstrapUserProfile(u),
      bootstrapUserProfile(u),
      bootstrapUserProfile(u)
    ]);
    expect(a.success && b.success && c.success).toBe(true);
    // só um par de upserts deve ter rodado
    expect((supabase.from as any).mock.calls.filter((c: any) => c[0] === "profiles").length).toBe(1);
  });

  it("retry após falha: 1ª tentativa falha, 2ª sucede", async () => {
    mockChain([
      { data: null, error: { message: "Network glitch" } }, // attempt 1 profiles fail
      { data: { user_id: "retry-1" }, error: null },         // attempt 2 profiles
      { data: { user_id: "retry-1" }, error: null }          // attempt 2 content
    ]);
    const r = await bootstrapUserProfile({ ...baseUser, id: "retry-1" });
    expect(r.success).toBe(true);
  }, 10000);

  it("falha permanente: retorna error sem loop infinito (max 3 tentativas)", async () => {
    mockChain([
      { data: null, error: { message: "Down" } },
      { data: null, error: { message: "Down" } },
      { data: null, error: { message: "Down" } },
      { data: null, error: { message: "Down" } }
    ]);
    const r = await bootstrapUserProfile({ ...baseUser, id: "fail-perm" });
    expect(r.success).toBe(false);
    expect(r.error).toBeTruthy();
  }, 10000);
});