import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AccessControl } from '@/components/auth/AccessControl';
import { useAuth } from '@/lib/auth';
import { ProfileStatusCard } from '@/components/profile/ProfileStatusCard';

vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal() as any;
  return {
    ...actual,
    useAuth: vi.fn(),
  };
});

const mockNavigate = vi.fn();
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ 
            data: { 
              company_name: 'Test Co',
              is_adapted: true,
              confirmed_fields: ['company_name', 'niche', 'core_offer', 'short_description', 'site_url', 'primary_cta', 'communication_tone', 'service_topics', 'monitored_keywords', 'service_groups', 'target_audience', 'signature_phrases', 'main_goal', 'brand_palette']
            }, 
            error: null 
          })),
        })),
      })),
    })),
  },
}));

describe('E2E: Access and Onboarding Journey', () => {
  it('should show visitor readonly mode and block actions', async () => {
    (useAuth as any).mockReturnValue({
      accessLevel: 'guest_readonly',
      isAnonymous: true,
      user: { id: 'anon' },
    });

    render(
      <AccessControl mode="disable" message="Visitor blocked">
        <button data-testid="action-btn">Action</button>
      </AccessControl>
    );

    const btn = screen.getByTestId('action-btn');
    expect(btn.parentElement?.parentElement).toHaveClass('cursor-not-allowed');
  });

  it('should guide incomplete authenticated user correctly', async () => {
    (useAuth as any).mockReturnValue({
      accessLevel: 'authenticated_incomplete',
      isAnonymous: false,
      user: { id: 'user-incomplete' },
      bootstrapStage: 'ready'
    });

    const { supabase } = await import('@/integrations/supabase/client');
    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ 
            data: { company_name: 'Test Co', is_adapted: false, confirmed_fields: [] }, 
            error: null 
          })),
        })),
      })),
    });

    await act(async () => {
      render(<ProfileStatusCard onEdit={vi.fn()} />);
    });
    
    expect(screen.getByText(/Completar Agora/i)).toBeInTheDocument();
  });

  it('should grant full access to validated user', async () => {
    (useAuth as any).mockReturnValue({
      accessLevel: 'authenticated_validated',
      isAnonymous: false,
      user: { id: 'user-validated' },
      bootstrapStage: 'ready'
    });

    const { supabase } = await import('@/integrations/supabase/client');
    // Ensure ALL fields are confirmed AND non-empty strings
    const confirmedFields = [
      'company_name', 'niche', 'core_offer', 'short_description', 'site_url', 
      'primary_cta', 'communication_tone', 'service_topics', 'monitored_keywords', 
      'service_groups', 'target_audience', 'signature_phrases', 'main_goal'
    ];
    const data: any = { 
      company_name: 'Test Co', 
      is_adapted: true, 
      confirmed_fields: confirmedFields,
      brand_palette: { primary: '#000' }
    };
    confirmedFields.forEach(f => { data[f] = 'filled'; });

    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ data, error: null })),
        })),
      })),
    });

    await act(async () => {
      render(<ProfileStatusCard onEdit={vi.fn()} />);
    });
    
    // Check for success elements
    expect(screen.getByText(/Status do Perfil/i)).toBeInTheDocument();
    expect(screen.getByText(/Adaptado/i)).toBeInTheDocument();
  });
});
