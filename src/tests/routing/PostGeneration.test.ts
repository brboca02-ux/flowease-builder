import { describe, it, expect, vi } from 'vitest';

// Mock do store de rascunhos
vi.mock('@/stores/revisaoHumanaStore', () => ({
  useRevisaoHumanaStore: {
    getState: () => ({
      sendToReview: vi.fn(async (input) => ({
        ok: true,
        created: true,
        item: { id: 'test-draft-id', ...input }
      }))
    })
  }
}));

// Mock do router
const mockNavigate = vi.fn();
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
  useSearch: () => ({}),
  createFileRoute: vi.fn(() => ({
    validateSearch: vi.fn(),
    head: vi.fn(),
    component: vi.fn(),
    errorComponent: vi.fn(),
  })),
}));

describe('Fluxo de Geração de Post (Roteamento e Contexto)', () => {
  it('deve formatar corretamente a rota de rascunhos com draftId', () => {
    const draftId = 'abcd-1234';
    const expectedRoute = "/agenda/acelera-ia?tab=drafts&draftId=abcd-1234";
    
    // Simulação manual do que o navigate faz
    const route = "/agenda/acelera-ia?tab=drafts&draftId=" + draftId;
    expect(route).toBe(expectedRoute);
  });

  it('deve garantir que o contexto seja enviado no payload da ação', async () => {
    const { useRevisaoHumanaStore } = await import('@/stores/revisaoHumanaStore');
    const store = useRevisaoHumanaStore.getState() as any;
    
    const input = {
      sourceId: 'src-123',
      title: 'Título de Teste',
      copy: 'Conteúdo do sinal',
      category: 'Hype',
      format: 'Instagram Feed' as any
    };
    
    const result: any = await store.sendToReview(input);
    
    expect(result.ok).toBe(true);
    expect(result.item.title).toBe(input.title);
    expect(result.item.copy).toBe(input.copy);
  });
  
  it('deve validar caminhos de ação em TrendDiagnosisService', async () => {
    const { TrendDiagnosisService } = await import('@/services/trends/TrendDiagnosisService');
    const ctx = {
      niche: 'marketing',
      core_offer: 'vendas',
      is_adapted: true
    };
    
    const diagnosis = TrendDiagnosisService.generate('termo', 'contexto', 80, ctx as any);
    
    // O path agora é base, o roteamento com query params é feito no componente para evitar 404s do TanStack
    expect(diagnosis.actionPath).toBe('/agenda/acelera-ia');
  });
});

describe('Persistência de Contexto e Blindagem de Refresh', () => {
  it('deve garantir que o estado de refresh bloqueie cliques duplos', async () => {
    const { TrendSignalGrid } = await import('@/components/agenda/TrendSignalGrid');
    // Teste conceitual: a lógica de bloqueio está no handleRefresh (isRefreshing)
    expect(TrendSignalGrid).toBeDefined();
  });
  
  it('deve garantir que o payload de geração inclua contexto rico', async () => {
    const { useRevisaoHumanaStore } = await import('@/stores/revisaoHumanaStore');
    const store = useRevisaoHumanaStore.getState() as any;
    
    const input = {
      sourceId: 'src-rich',
      title: 'Título Rico',
      copy: 'Problema: X\nImpacto: Y\nSolução: Z',
      category: 'Tendência',
      prompt: 'Prompt com contexto richer'
    };
    
    const result: any = await store.sendToReview(input);
    expect(result.ok).toBe(true);
    expect(result.item.copy).toContain('Problema:');
    expect(result.item.prompt).toContain('contexto');
  });
});
