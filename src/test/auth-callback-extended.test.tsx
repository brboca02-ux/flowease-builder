import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { setupSupabaseMocks, simulateCallbackUrl, createRealSession } from "./auth-test-utils";
import { Route } from "@/routes/auth.callback";
import React from "react";

const { supabaseMock } = setupSupabaseMocks();

// Mock do TanStack Router
const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: any) => ({ options }),
  useNavigate: () => mockNavigate,
}));

const AuthCallbackPage = (Route as any).options.component;

describe("Auth Callback - Extended Scenarios", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve tratar erro 'access_denied' amigavelmente", async () => {
    simulateCallbackUrl({ error: "access_denied", error_description: "User cancelled" });
    (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/User cancelled/i)).toBeDefined();
    });
  });

  it("deve tratar erro 'invalid_request' e oferecer volta ao login", async () => {
    simulateCallbackUrl({ error: "invalid_request", error_description: "Malformed request" });
    (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/Malformed request/i)).toBeDefined();
      expect(screen.getByRole("button", { name: /Voltar para o login/i })).toBeDefined();
    });
  });

  it("deve processar tokens no hash (estilo OAuth/Email antigo) além de query params", async () => {
    simulateCallbackUrl({}, "access_token=hash-token&refresh_token=hash-refresh&next=/agenda/custom");
    
    // O getSession deve ser chamado após o delay de 500ms
    (supabaseMock.auth.getSession as any).mockResolvedValue({ 
      data: { session: createRealSession() }, 
      error: null 
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/agenda/custom", replace: true }));
    }, { timeout: 2000 });
  });

  it("deve redirecionar para /login se não houver sessão nem erro na URL (fallback de segurança)", async () => {
    simulateCallbackUrl({});
    (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/login", replace: true }));
    });
  });
});
