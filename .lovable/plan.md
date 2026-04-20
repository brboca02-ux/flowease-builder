

# Refinamentos AutoFlow Academy — UX, Fidelidade Visual e Antecipação de Erros

Incrementos sobre o plano arquitetural já aprovado. Foco em manter o usuário dentro do editor, acelerar feedback visual e gerenciar expectativas sobre o modo demo.

## 1. Navegação 100% via Overlays

- **Remover** as rotas `/templates` e `/data-store` do plano anterior. Tudo vive em `/`.
- **Templates** → botão na sidebar abre `<Dialog>` shadcn `max-w-6xl h-[80vh]`, renderizando `TemplatesGallery` por dentro. Ao escolher template: fecha dialog, substitui nodes/edges no store, toast de confirmação.
- **Data Store** → botão na sidebar abre `<Sheet side="right" className="sm:max-w-2xl">`, renderizando `DataStoreTable`.
- Itens da sidebar viram `<button>` controlando estado local (`useState`), não `<Link>`.

## 2. Simulação acelerada

Timings ajustados em `runSimulation()`:

```text
RSS    → t=0ms
OpenAI → t=400ms
Sheets → t=800ms
Buffer → t=1200ms
Toast  → t=1500ms
```

Duração da animação CSS das edges encurta para `~1.4s` total.

## 3. Modo Zen — Painel não-modal que empurra o canvas

- Layout do editor vira flex de 3 colunas: `<sidebar | canvas-wrapper | config-panel>`.
- `ConfigDrawer` deixa de ser shadcn `<Sheet>` overlay e vira **painel lateral fixo** (`<aside className="w-96 border-l bg-background">`) renderizado condicionalmente quando `selectedNodeId` ou `isPinnedConfig`.
- Canvas reflui automaticamente (React Flow detecta resize via `ResizeObserver` interno).
- Botão "📌 Fixar Painel" no header do painel alterna `isPinnedConfig` no store. Fixado: painel permanece aberto ao trocar de nó (apenas troca conteúdo). Não-fixado: fecha ao desselecionar.
- Botão X sempre fecha e limpa seleção.

## 4. Antecipação de erros

**A. Toasts educacionais**
- Helper `notifyDemoMode(action)` em `src/lib/demo-notify.ts`.
- Disparado em: clique em `▶ Run Once` e em qualquer submit/save de form de configuração com credencial (URL feed, API key, Sheet ID, token Buffer).
- Sonner com `duration: 5000`, ícone Info, título "🛠️ Modo Simulação Ativo", descrição padrão.

**B. Fallback do canvas**
- `src/components/workflow/CanvasErrorBoundary.tsx` — class component com `componentDidCatch`. Em erro: card central com botão "🔄 Forçar Renderização" que reseta `key` no canvas (force remount).
- `<Suspense fallback={<CanvasSkeleton />}>` envolve `<WorkflowCanvas />`.
- `CanvasSkeleton.tsx`: dot-grid `#F8F9FA` + 4 `<Skeleton>` posicionados onde os nós aparecerão + linhas SVG cinza pontilhadas estáticas. Visual contínuo durante carregamento.

## 5. SocialPublisherNode (Buffer → Instagram)

Novo node-type `socialPublisher` em `nodeRegistry.ts`:

```text
┌─────────────────────────────┐
│ ▮ barra topo: gradiente     │  Buffer #2C4BFF → Instagram #E4405F
│  [Buffer]   Create Post     │
│             Buffer → IG     │
│                       (IG)●─│  badge abs bottom-right
└─────────────────────────────┘
   ●→ porta entrada esquerda
```

- `SocialPublisherNode.tsx` com handle só na esquerda.
- Badge: `<div className="absolute -bottom-1 -right-1 size-6 rounded-full bg-[#E4405F] ring-2 ring-white grid place-items-center">` com ícone Instagram lucide.
- Substitui o nó "Buffer/Instagram" genérico do plano original no fluxo demo inicial.

## 6. Alert "planilha fantasma"

No `ConfigDrawer` quando `node.type === 'googleSheets'`, no topo do form:

```tsx
<Alert>
  <Info className="h-4 w-4" />
  <AlertTitle>Demonstração</AlertTitle>
  <AlertDescription>
    Esta é uma planilha local simulada. Para conectar uma planilha real do Google,
    utilize o menu "Integrações" (não implementado).
  </AlertDescription>
</Alert>
```

## 7. Easter Egg "Modo Pro" 🥚

- Estado `proMode: boolean` no `workflowStore` (persistido).
- `EditorHeader`: `useRef<number[]>` armazena timestamps de clique no `<h1>`. Filtra >1s atrás; se length ≥ 3 → ativa `proMode`, reseta.
- Quando `proMode`:
  - Badge "Operacional" → "✨ Modo Pro Ativado" (gradient violet→fuchsia).
  - Background do canvas muda de dot-grid para line-grid sutil em `#F0F4F8` (classe condicional no wrapper).
  - Toast único: "🎉 Modo Pro desbloqueado! Você é nível ninja."

## Arquivos novos/alterados vs plano anterior

```text
REMOVIDO do plano:
✗ src/routes/templates.tsx
✗ src/routes/data-store.tsx

NOVOS:
+ src/lib/demo-notify.ts
+ src/components/workflow/CanvasErrorBoundary.tsx
+ src/components/workflow/CanvasSkeleton.tsx
+ src/components/workflow/nodes/SocialPublisherNode.tsx
+ src/components/templates/TemplatesDialog.tsx
+ src/components/data-store/DataStoreSheet.tsx

ALTERADOS no plano:
~ workflowStore: + isPinnedConfig, proMode, titleClickCount; timings ajustados
~ ConfigDrawer: vira painel lateral fixo (não Sheet overlay), botão fixar, alert Sheets
~ EditorHeader: handler easter egg, badge dinâmica
~ AppSidebar: Templates/DataStore viram buttons que abrem overlays
~ WorkflowCanvas: wrap em ErrorBoundary + Suspense, classe condicional pro
~ src/routes/index.tsx: layout flex 3 colunas
```

## Detalhes técnicos

- **Painel lateral em vez de Sheet overlay**: implementado como `<aside>` no flex shell do editor — garante reflow real do canvas (React Flow re-mede via `ResizeObserver`). Evita complicações com `modal={false}` do Radix.
- **Detecção de cliques rápidos no título**: `useRef<number[]>` + filtro de timestamps < 1000ms.
- **Persistência seletiva**: `proMode` e `isPinnedConfig` entram no `partialize` do persist middleware do Zustand.
- **Sonner**: `<Toaster />` já configurado em `__root.tsx`; usar import direto de `sonner`.

## Fora de escopo (mantém do plano original)

Backend, autenticação, execução real, IA Co-Pilot, auto-layout Dagre, ROI dashboard, histórico de execuções persistido.

