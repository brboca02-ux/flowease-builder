import { describe, it, expect, vi, beforeEach } from "vitest";
import { supabase } from "@/integrations/supabase/client";

// Mock supabase client
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn(),
    })),
    auth: {
      getUser: vi.fn(),
    }
  }
}));

import { useUpdateProfile } from "../agenda-api";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  }
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe("agenda-api Hardening Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it("useUpdateProfile - deve falhar se encontrar múltiplos registros (integridade)", async () => {
    const mockAuth = { data: { user: { id: "user123" } }, error: null };
    (supabase.auth.getUser as any).mockResolvedValue(mockAuth);

    const mockResponse = {
      data: [{ id: 1 }, { id: 2 }],
      error: null,
      count: 2
    };
    
    const fromSpy = supabase.from as any;
    const maybeSingleSpy = vi.fn().mockResolvedValue(mockResponse);
    fromSpy.mockReturnValue({
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: maybeSingleSpy
    });

    const { result } = renderHook(() => useUpdateProfile(), { wrapper });

    await expect(result.current.mutateAsync({ display_name: "New Name" }))
      .rejects.toThrow("Integridade de dados violada em profiles: múltiplos registros encontrados.");
  });

  it("useUpdateProfile - deve falhar se o registro sumir (RLS ou delete concorrente)", async () => {
    const mockAuth = { data: { user: { id: "user123" } }, error: null };
    (supabase.auth.getUser as any).mockResolvedValue(mockAuth);

    const mockResponse = {
      data: null,
      error: null,
      count: 0
    };
    
    const fromSpy = supabase.from as any;
    const maybeSingleSpy = vi.fn().mockResolvedValue(mockResponse);
    fromSpy.mockReturnValue({
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: maybeSingleSpy
    });

    const { result } = renderHook(() => useUpdateProfile(), { wrapper });

    await expect(result.current.mutateAsync({ display_name: "New Name" }))
      .rejects.toThrow("Registro obrigatório não encontrado em profiles.");
  });
});