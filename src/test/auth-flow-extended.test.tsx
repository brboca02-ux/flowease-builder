import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/lib/auth";
import { setupSupabaseMocks, createAnonSession, createRealSession } from "./auth-test-utils";
import React from "react";

const { supabaseMock } = setupSupabaseMocks();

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
  });

  describe("1. Rehidratação e Persistência", () => {
    it("deve manter sessão anônima no reload", async () => {
      const anonSession = createAnonSession();
      (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: anonSession }, error: null });

      render(<AuthProvider><AuthStatus /></AuthProvider>);

      await waitFor(() => {
        expect(screen.getByTestId("user-id").textContent).toBe(anonSession.user.id);
        expect(screen.getByTestId("is-anon").textContent).toBe("true");
      });
      expect(supabaseMock.auth.signInAnonymously).not.toHaveBeenCalled();
    });

    it("deve limpar storage e não quebrar em erro 400 no reload", async () => {
      (supabaseMock.auth.getSession as any).mockResolvedValue({ 
        data: { session: null }, 
        error: { status: 400, message: "Expired or invalid" } 
      });

      render(<AuthProvider><AuthStatus /></AuthProvider>);

      await waitFor(() => {
        expect(supabaseMock.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
      });
      // Deve cair no fallback controlado (não crashar)
      expect(screen.queryByTestId("loading")).toBeNull();
    });
  });

  describe("4. Sign Out Local", () => {
    it("deve executar signOut local e limpar estado", async () => {
      const session = createRealSession();
      (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session }, error: null });

      render(<AuthProvider><AuthStatus /></AuthProvider>);
      
      await waitFor(() => expect(screen.getByTestId("user-id").textContent).toBe(session.user.id));

      fireEvent.click(screen.getByTestId("signout-btn"));

      await waitFor(() => {
        expect(supabaseMock.auth.signOut).toHaveBeenCalled();
      });
    });
  });

  describe("8. Sincronização de Abas", () => {
    it("deve reagir a mudanças de estado vindas de outras abas via onAuthStateChange", async () => {
      render(<AuthProvider><AuthStatus /></AuthProvider>);
      
      // Simula evento do Supabase (ex: login em outra aba)
      const onAuthCallback = (supabaseMock.auth.onAuthStateChange as any).mock.calls[0][0];
      const newSession = createRealSession("other-tab-user");
      
      await waitFor(() => {
        onAuthCallback("SIGNED_IN", newSession);
      });

      await waitFor(() => {
        expect(screen.getByTestId("user-id").textContent).toBe("other-tab-user");
        expect(screen.getByTestId("is-anon").textContent).toBe("false");
      });
    });
  });
});
