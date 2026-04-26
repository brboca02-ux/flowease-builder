import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { setupSupabaseMocks, supabaseMock } from "./auth-test-utils";
import React from "react";

// Mock Supabase
vi.mock("@/integrations/supabase/client", () => ({
  supabase: supabaseMock,
}));

// Mock Router
const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: any) => ({ options }),
  useNavigate: () => mockNavigate,
  useSearch: () => ({ redirect: "/agenda", mode: "signin" }),
  Link: ({ children }: any) => <a>{children}</a>,
}));

// Mock useAuth
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: null, loading: false, isAnonymous: false }),
}));

// Mock visitor-audit
vi.mock("@/lib/visitor-audit", () => ({
  migrateVisitorData: vi.fn(),
  logVisitorActivity: vi.fn(),
}));

import { Route } from "@/routes/login";
const LoginPage = (Route as any).options.component;

describe("Login Page - Security & UX", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve desativar o botão de submit durante o processamento", async () => {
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
    
    fireEvent.click(submitBtn);
    
    expect(submitBtn).toBeDisabled();
  });

  it("deve mapear erro de credenciais incorretas", async () => {
    (supabaseMock.auth.signInWithPassword as any).mockResolvedValue({
      data: { session: null },
      error: { status: 400, message: "Invalid login credentials" }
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
