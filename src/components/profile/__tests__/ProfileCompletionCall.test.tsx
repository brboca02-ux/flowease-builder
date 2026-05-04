import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProfileCompletionCall } from "../ProfileCompletionCall";
import { useAuth } from "@/lib/auth";
import { useContentProfile } from "@/lib/agenda-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// Mock TanStack Router
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: any) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/lib/agenda-api", () => ({
  useContentProfile: vi.fn(),
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

function renderWithClient(node: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

describe("ProfileCompletionCall Banner System", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const validProfileData = {
    company_name: "Test Co",
    niche: "Marketing",
    core_offer: "Service",
    short_description: "Desc",
    site_url: "https://test.com",
    primary_cta: "Call",
    communication_tone: "Formal",
    service_topics: ["A"],
    monitored_keywords: ["B"],
    service_groups: { group: [] },
    confirmed_fields: ["company_name", "niche", "core_offer", "short_description", "site_url", "primary_cta", "communication_tone", "service_topics", "monitored_keywords", "service_groups"],
    target_audience: "SMBs",
    signature_phrases: ["Test"],
    main_goal: "Growth",
    brand_palette: { primary: "#000" },
    is_adapted: true
  };

  it("renders Priority 1 Alert when profile is incomplete", () => {
    (useAuth as any).mockReturnValue({ accessLevel: 'authenticated_incomplete' });
    (useContentProfile as any).mockReturnValue({
      data: { ...validProfileData, confirmed_fields: [], is_adapted: false },
      isLoading: false,
    });

    renderWithClient(<ProfileCompletionCall />);

    expect(screen.getByText(/Falta pouco para liberar acesso completo/)).toBeInTheDocument();
  });

  it("renders Priority 2 Optimization Banner when partially complete but NOT 'authenticated_incomplete'", () => {
    (useAuth as any).mockReturnValue({ accessLevel: 'authenticated_validated' });
    (useContentProfile as any).mockReturnValue({
      data: { 
        ...validProfileData,
        target_audience: null // missing secondary field makes it < 100%
      },
      isLoading: false,
    });

    renderWithClient(<ProfileCompletionCall />);

    expect(screen.getByText(/Otimização IA/)).toBeInTheDocument();
  });

  it("renders nothing when profile is fully validated", () => {
    (useAuth as any).mockReturnValue({ accessLevel: 'authenticated_validated' });
    (useContentProfile as any).mockReturnValue({
      data: validProfileData,
      isLoading: false,
    });

    renderWithClient(<ProfileCompletionCall />);

    expect(screen.queryByText(/Falta pouco para liberar acesso completo/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Otimização IA/)).not.toBeInTheDocument();
  });
});
