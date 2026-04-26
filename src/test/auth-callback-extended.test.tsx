import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { supabaseMock, simulateCallbackUrl, createRealSession } from "./auth-test-utils";
import React from "react";

// Mocks hoisted
vi.mock("@/integrations/supabase/client", () => ({
  supabase: supabaseMock,
}));

const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: any) => ({ options }),
  useNavigate: () => mockNavigate,
}));

// Import atrasado
import { Route } from "@/routes/auth.callback";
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

  it("deve tratar erro 'invalid_request'", async () => {
    simulateCallbackUrl({ error: "invalid_request", error_description: "Malformed" });
    (supabaseMock.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/Malformed/i)).toBeDefined();
    });
  });

  it("deve processar tokens no hash", async () => {
    simulateCallbackUrl({}, "access_token=hash-token&next=/agenda/custom");
    (supabaseMock.auth.getSession as any).mockResolvedValue({ 
      data: { session: createRealSession() }, 
      error: null 
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/agenda/custom", replace: true }));
    }, { timeout: 2000 });
  });
});
