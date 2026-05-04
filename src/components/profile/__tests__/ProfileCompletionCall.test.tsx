import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
    confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords", "target_audience", "signature_phrases", "main_goal", "brand_palette", "short_description", "site_url"],
    target_audience: "SMBs",
    signature_phrases: ["Test"],
    main_goal: "Growth",
    brand_palette: { primary: "#000" },
    is_adapted: true
  };

  it("renders Priority 1 Alert when profile is incomplete", async () => {
    (useAuth as any).mockReturnValue({ accessLevel: 'authenticated_incomplete' });
    (useContentProfile as any).mockReturnValue({
      data: { ...validProfileData, confirmed_fields: [], is_adapted: false },
      isLoading: false,
    });

    renderWithClient(<ProfileCompletionCall />);

    await waitFor(() => {
      expect(screen.getByText(/Falta pouco para liberar acesso completo/)).toBeInTheDocument();
    });
  });

  it("renders Priority 2 Optimization Banner when partially complete but NOT 'authenticated_incomplete'", async () => {
    // Force a state where it's NOT fully validated but also NOT in 'incomplete' access level
    (useAuth as any).mockReturnValue({ accessLevel: 'authenticated_validated' });
    (useContentProfile as any).mockReturnValue({
      data: { 
        ...validProfileData,
        confirmed_fields: ["company_name"], // Only one confirmed = Not Adapted = Not Fully Validated
        is_adapted: false
      },
      isLoading: false,
    });

    renderWithClient(<ProfileCompletionCall />);

    await waitFor(() => {
      expect(screen.getByText(/Otimização IA/)).toBeInTheDocument();
    });
  });

  it("renders nothing when profile is fully validated", async () => {
    (useAuth as any).mockReturnValue({ accessLevel: 'authenticated_validated' });
    (useContentProfile as any).mockReturnValue({
      data: validProfileData,
      isLoading: false,
    });

    renderWithClient(<ProfileCompletionCall />);

    // Wait a bit to ensure useEffect has run
    await new Promise(r => setTimeout(r, 100));
    expect(screen.queryByText(/Falta pouco para liberar acesso completo/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Otimização IA/)).not.toBeInTheDocument();
  });
});
