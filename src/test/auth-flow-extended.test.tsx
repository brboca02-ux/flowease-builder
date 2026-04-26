import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import React from "react";

// Mock do supabase client com objeto literal para evitar problemas de hoisting
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      signInAnonymously: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
  },
}));

// Agora importamos as dependências que usam o mock
import { supabase } from "@/integrations/supabase/client";
import { AuthProvider, useAuth } from "@/lib/auth";
import { createAnonSession, createRealSession } from "./auth-test-utils";

const supabaseMock = supabase as any;

const AuthStatus = () => {
  const { user, loading, isAnonymous, signOut } = useAuth();
  if (loading) return <div data-testid="loading">Loading...</div>;
  return (
    <div>
      <div data-testid="user-id">{user?.id || "no-user"}</div>
      <div data-testid="is-anon">{isAnonymous ? "true" : "false"}</div>
      <button onClick={() => signOut()} data-testid="signout-btn">Sign Out</button>
    </div>
  );
};

describe("Auth Flow - Extended Scenarios", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });
    (supabaseMock.auth.signInAnonymously as any).mockResolvedValue({ 
      data: { session: createAnonSession() }, 
      error: null 
    });
  });

  describe("1. Rehidratação e Persistência", () => {
    it("deve manter sessão anônima no reload", async () => {
      const anonSession = createAnonSession("anon-target");
      (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: anonSession }, error: null });

      render(<AuthProvider><AuthStatus /></AuthProvider>);

      await waitFor(() => {
        expect(screen.getByTestId("user-id").textContent).toBe("anon-target");
      });
    });

    it("deve limpar storage local em erro 400 no reload", async () => {
      (supabaseMock.auth.getSession as any).mockResolvedValue({ 
        data: { session: null }, 
        error: { status: 400, message: "Invalid session" } 
      });

      render(<AuthProvider><AuthStatus /></AuthProvider>);

      await waitFor(() => {
        expect(supabaseMock.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
      });
    });
  });

  describe("8. Sincronização de Abas", () => {
    it("deve reagir a SIGNED_IN em outra aba", async () => {
      render(<AuthProvider><AuthStatus /></AuthProvider>);
      
      // Captura o callback registrado pelo Provider
      const onAuthCallback = (supabaseMock.auth.onAuthStateChange as any).mock.calls.find(
        (call: any) => typeof call[0] === 'function'
      )[0];
      
      const newSession = createRealSession("other-tab-user");
      
      await act(async () => {
        onAuthCallback("SIGNED_IN", newSession);
      });

      await waitFor(() => {
        expect(screen.getByTestId("user-id").textContent).toBe("other-tab-user");
        expect(screen.getByTestId("is-anon").textContent).toBe("false");
      });
    });
  });
});
