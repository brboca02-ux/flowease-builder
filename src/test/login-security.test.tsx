import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Route } from "@/routes/login";
import { setupSupabaseMocks } from "./auth-test-utils";
import React from "react";

const { supabaseMock } = setupSupabaseMocks();

// Mock do TanStack Router
const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: any) => ({ options }),
  useNavigate: () => mockNavigate,
  useSearch: () => ({ redirect: "/agenda", mode: "signin" }),
  Link: ({ children }: any) => <a>{children}</a>,
}));

// Mock do useAuth
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: null, loading: false, isAnonymous: false }),
}));

// Mock do visitor-audit
vi.mock("@/lib/visitor-audit", () => ({
  migrateVisitorData: vi.fn(),
  logVisitorActivity: vi.fn(),
}));

const LoginPage = (Route as any).options.component;

describe("Login Page - Security & UX", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve bloquear múltiplos submits (concorrência) desativando o botão", async () => {
    // Simula delay no supabase
    (supabaseMock.auth.signInWithPassword as any).mockImplementation(() => 
      new Promise(resolve => setTimeout(() => resolve({ data: { user: {} }, error: null }), 100))
    );

    render(<LoginPage />);

    const emailInput = screen.getByLabelText(/E-mail/i);
    const passwordInput = screen.getByLabelText(/Senha/i);
    const submitBtn = screen.getByRole("button", { name: /^Entrar$/i });

    fireEvent.change(emailInput, { target: { value: "test@example.com" } });
    fireEvent.change(passwordInput, { target: { value: "password123" } });
    
    // Primeiro clique
    fireEvent.click(submitBtn);
    
    // Deve ficar desativado imediatamente
    expect(submitBtn).toBeDisabled();
    expect(screen.getByTestId("loader")).toBeDefined(); // Loader2 costuma ter esse comportamento ou similar
  });

  it("deve mapear erros técnicos (invalid_grant) para mensagens amigáveis", async () => {
    (supabaseMock.auth.signInWithPassword as any).mockResolvedValue({
      data: { session: null },
      error: { status: 400, message: "Invalid login credentials", code: "invalid_grant" }
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/E-mail/i), { target: { value: "wrong@example.com" } });
    fireEvent.change(screen.getByLabelText(/Senha/i), { target: { value: "wrongpass" } });
    fireEvent.click(screen.getByRole("button", { name: /^Entrar$/i }));

    await waitFor(() => {
      expect(screen.getByText(/E-mail ou senha incorretos/i)).toBeDefined();
    });
  });
});
