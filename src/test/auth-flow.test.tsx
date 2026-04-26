import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { supabase } from "@/integrations/supabase/client";
import { AuthProvider, useAuth } from "@/lib/auth";
import React from "react";

// Mock do supabase client
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      signInAnonymously: vi.fn(),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signOut: vi.fn(),
    },
  },
}));

// Componente de teste simples para verificar o estado da auth
const AuthStatus = () => {
  const { user, loading, isAnonymous } = useAuth();
  if (loading) return <div data-testid="loading">Loading...</div>;
  if (!user) return <div data-testid="no-user">No User</div>;
  return (
    <div data-testid="user-info">
      <span data-testid="user-id">{user.id}</span>
      <span data-testid="is-anon">{isAnonymous ? "true" : "false"}</span>
    </div>
  );
};

describe("Auth Integration Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default mock behavior
    (supabase.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });
    (supabase.auth.signInAnonymously as any).mockResolvedValue({ 
      data: { session: { user: { id: "anon-123", is_anonymous: true } } }, 
      error: null 
    });
  });

  it("deve iniciar sessão anônima se não houver usuário logado", async () => {
    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    );

    expect(screen.getByTestId("loading")).toBeDefined();

    await waitFor(() => {
      expect(supabase.auth.signInAnonymously).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("anon-123");
      expect(screen.getByTestId("is-anon").textContent).toBe("true");
    });
  });

  it("deve recuperar sessão existente se disponível", async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ 
      data: { session: { user: { id: "real-user-456", is_anonymous: false } } }, 
      error: null 
    });

    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("real-user-456");
      expect(screen.getByTestId("is-anon").textContent).toBe("false");
    });
    
    expect(supabase.auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it("deve limpar sessão local se getSession retornar erro 400", async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ 
      data: { session: null }, 
      error: { status: 400, message: "Invalid session" } 
    });

    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    });
  });
});
