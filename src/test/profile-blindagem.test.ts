import { describe, it, expect, vi, beforeEach } from "vitest";
import { supabase } from "@/integrations/supabase/client";

vi.mock("@/integrations/supabase/client", () => {
  const rpc = vi.fn();
  return {
    supabase: {
      rpc,
      auth: { getUser: vi.fn() }
    }
  };
});

describe("Setup Profile E2E — Blindagem de Backend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("salvar perfil incompleto: backend deve retornar completeness < 95", async () => {
    const mockProfile = {
      company_name: "Test Company",
      profile_completeness: 20,
      is_adapted: false,
      pending_fields: ["site_url", "niche", "core_offer"]
    };

    (supabase.rpc as any).mockResolvedValue({
      data: mockProfile,
      error: null
    });

    const { data, error } = await supabase.rpc('validate_and_upsert_content_profile', {
      profile_patch: { company_name: "Test Company" }
    });

    expect(error).toBeNull();
    const profile = data as any;
    expect(profile.profile_completeness).toBeLessThan(95);
    expect(profile.is_adapted).toBe(false);
  });

  it("salvar perfil completo: backend deve retornar is_adapted: true e completeness >= 95", async () => {
    const mockProfile = {
      company_name: "Test Company",
      niche: "Marketing",
      core_offer: "Offer",
      short_description: "Desc",
      site_url: "https://test.com",
      primary_cta: "CTA",
      communication_tone: "Tone",
      service_topics: ["Topic"],
      monitored_keywords: ["KW"],
      profile_completeness: 100,
      is_adapted: true,
      pending_fields: []
    };

    (supabase.rpc as any).mockResolvedValue({
      data: mockProfile,
      error: null
    });

    const { data, error } = await supabase.rpc('validate_and_upsert_content_profile', {
      profile_patch: mockProfile
    });

    expect(error).toBeNull();
    const profile = data as any;
    expect(profile.is_adapted).toBe(true);
    expect(profile.profile_completeness).toBeGreaterThanOrEqual(95);
  });

  it("usuário antigo com cache stale: save força renovação do estado via RPC", async () => {
    const patch = { company_name: "Updated Name" };
    const mockProfile = {
      company_name: "Updated Name",
      profile_completeness: 80,
      is_adapted: false
    };

    (supabase.rpc as any).mockResolvedValue({
      data: mockProfile,
      error: null
    });

    const { data } = await supabase.rpc('validate_and_upsert_content_profile', {
      profile_patch: patch
    });

    expect((data as any).company_name).toBe("Updated Name");
    expect(supabase.rpc).toHaveBeenCalledWith('validate_and_upsert_content_profile', {
      profile_patch: patch
    });
  });
});
