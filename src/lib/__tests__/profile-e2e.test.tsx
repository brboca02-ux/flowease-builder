import { describe, it, expect, vi, beforeEach } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { renderHook, act } from "@testing-library/react";
import { useUpsertContentProfile } from "../agenda-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// Mock Supabase
vi.mock("@/integrations/supabase/client", () => {
  return {
    supabase: {
      rpc: vi.fn(),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-123" } } })
      }
    }
  };
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false }
  }
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe("useUpsertContentProfile E2E logic", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it("deve chamar a RPC validate_and_upsert_content_profile corretamente", async () => {
    const mockProfile = { 
      company_name: "Test Corp", 
      is_adapted: true, 
      profile_completeness: 100 
    };
    
    (supabase.rpc as any).mockResolvedValue({
      data: mockProfile,
      error: null
    });

    const { result } = renderHook(() => useUpsertContentProfile(), { wrapper });

    await act(async () => {
      const data = await result.current.mutateAsync({ company_name: "Test Corp" });
      expect(data).toEqual(mockProfile);
    });

    expect(supabase.rpc).toHaveBeenCalledWith(
      'validate_and_upsert_content_profile',
      { profile_patch: { company_name: "Test Corp" } }
    );
  });

  it("deve propagar erro da RPC", async () => {
    (supabase.rpc as any).mockResolvedValue({
      data: null,
      error: { message: "Validation failed" }
    });

    const { result } = renderHook(() => useUpsertContentProfile(), { wrapper });

    await act(async () => {
      try {
        await result.current.mutateAsync({ company_name: "" });
      } catch (e: any) {
        expect(e.message).toBe("Validation failed");
      }
    });
  });
});
