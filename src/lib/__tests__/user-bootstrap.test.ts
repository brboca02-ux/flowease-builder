import { describe, it, expect, vi, beforeEach } from "vitest";
import { bootstrapUserProfile, resetBootstrapCache } from "../user-bootstrap";
import { supabase } from "@/integrations/supabase/client";

// Mock simplificado e reconfigurável
vi.mock("@/integrations/supabase/client", () => {
  const mockFrom = vi.fn();
  return {
    supabase: {
      from: mockFrom,
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-123" } } })
      }
    }
  };
});

describe("user-bootstrap logic", () => {
  const mockUser = {
    id: "user-123",
    email: "test@example.com",
    user_metadata: { full_name: "Test User" }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetBootstrapCache();
  });

  it("should create profiles and content profile with defaults", async () => {
    const mockMaybeSingle = vi.fn()
      .mockResolvedValueOnce({ data: { display_name: "Test User" }, error: null }) // profiles upsert
      .mockResolvedValueOnce({ data: { user_id: "user-123" }, error: null }); // content_profile upsert

    (supabase.from as any).mockReturnValue({
      upsert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: mockMaybeSingle
    });

    const result = await bootstrapUserProfile(mockUser as any);

    expect(result.success).toBe(true);
    expect(supabase.from).toHaveBeenCalledWith("profiles");
    expect(supabase.from).toHaveBeenCalledWith("user_content_profile");
  });

  it("should handle persistent failures gracefully (after retries)", async () => {
    // Todas as tentativas falham (4+ chamadas)
    const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: { message: "DB Error" } });

    (supabase.from as any).mockReturnValue({
      upsert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: mockMaybeSingle
    });

    const result = await bootstrapUserProfile({ ...mockUser, id: "fail-legacy" } as any);

    expect(result.success).toBe(false);
    expect(result.error).toBe("DB Error");
  }, 10000);

  it("should retry internally and succeed on 2nd attempt", async () => {
    const mockMaybeSingle = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { message: "Network Error" } })
      .mockResolvedValueOnce({ data: { display_name: "Test" }, error: null })
      .mockResolvedValueOnce({ data: { user_id: "user-retry" }, error: null });

    (supabase.from as any).mockReturnValue({
      upsert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: mockMaybeSingle
    });

    const result = await bootstrapUserProfile({ ...mockUser, id: "user-retry" } as any);
    expect(result.success).toBe(true);
  }, 10000);
});
