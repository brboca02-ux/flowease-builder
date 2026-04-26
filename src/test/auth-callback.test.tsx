import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { supabase } from "@/integrations/supabase/client";
import React from "react";

// Mock do supabase
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
    },
  },
}));

// Mock do TanStack Router hooks
const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: (path: string) => {
    return (options: any) => {
      return { options };
    };
  },
  useNavigate: () => mockNavigate,
}));

// Import atrasado para usar os mocks
import { Route } from "@/routes/auth.callback";
const AuthCallbackPage = (Route as any).options.component;

describe("Auth Callback Page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock global location
    delete (window as any).location;
    window.location = { 
      origin: "http://localhost", 
      pathname: "/auth/callback", 
      search: "", 
      hash: "" 
    } as any;
  });

  it("deve redirecionar para /agenda em caso de sucesso", async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ 
      data: { session: { user: { id: "user-1" } } }, 
      error: null 
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/agenda", replace: true }));
    }, { timeout: 2000 });
  });

  it("deve redirecionar para o parâmetro 'next' se presente", async () => {
    window.location.search = "?next=/agenda/settings";
    (supabase.auth.getSession as any).mockResolvedValue({ 
      data: { session: { user: { id: "user-1" } } }, 
      error: null 
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/agenda/settings", replace: true }));
    });
  });

  it("deve mostrar erro se não houver sessão", async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ data: { session: null }, error: null });
    window.location.search = "?error=access_denied&error_description=User+denied+access";

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(screen.getByText(/User denied access/i)).toBeDefined();
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });
});
