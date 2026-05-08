## Objetivo
Implementar a **Rodada 2** e **Rodada 3** da estratégia de evolução do FlowEase: criar a rota `/home` (Cockpit Executivo) como nova entrada do sistema, estabelecendo uma hierarquia visual clara entre tarefas, automações e resultados, além de exibir o ROI financeiro estimado no topo.

**Escopo:**
- Criação da rota `/home` e redirecionamento de `/` para `/home`.
- Dashboard com cards de boas-vindas, ROI estimado, resumo de agenda e status de automações.
- Toggle entre Visão Executiva (R$) e Visão Operacional.
- Sem auth, sem login, sem backend novo.

## Diagnóstico e Estrutura
- Atualmente `/` redireciona para `/agenda`. Vamos alterar para redirecionar para `/home`.
- O cockpit deve ser "estático" em termos de dados (usando mocks ou lendo o que já existe nos stores locais) para garantir usabilidade imediata.

## Plano de Implementação

### 1. Criar `src/lib/cockpit-metrics.ts`
Centralizar o cálculo de métricas e ROI estimado.
- Horas economizadas (ex: 2h por post criado, 1h por agendamento).
- Valor da hora (default: R$ 150/h - configurável futuramente).
- ROI = (Posts Gerados * 2h + Automações * 0.5h) * ValorHora.

### 2. Criar nova rota `src/routes/home.tsx`
- Definir a rota `/home`.
- Renderizar o componente `HomeCockpit`.

### 3. Criar Componentes do Cockpit (`src/components/home/`)
- `HomeCockpit.tsx`: Layout principal (Grid).
- `RoiSummaryCard.tsx`: Card de impacto financeiro com toggle Executivo/Operacional.
- `HomeAgendaSummary.tsx`: Mini calendário ou lista de próximos posts.
- `HomeAutomationSummary.tsx`: Status simplificado das integrações (Make/Buffer).
- `HomeNextActions.tsx`: CTAs principais (Criar Post, Ver Agenda, Configurar).

### 4. Atualizar Redirecionamento em `src/routes/index.tsx`
- Alterar `RedirectToAgenda` para `RedirectToHome`.
- Apontar `<Navigate to="/home" />`.

### 5. Atualizar Navegação Lateral (Sidebar)
- Garantir que o link de "Home" ou "Dashboard" aponte para `/home`.
- Verificar se o componente de navegação global permite transição suave.

## Detalhes do ROI Financeiro
- **Visão Executiva:** "Economia Estimada: R$ 4.500,00".
- **Visão Operacional:** "30 horas economizadas este mês".
- Tooltip explicativo: "Cálculo baseado em tempo médio de criação manual vs automação FlowEase".

## Relatório Final Exigido
1. Arquivos alterados.
2. Comportamento da rota `/`.
3. Demonstração da Hierarquia Visual (Cockpit -> Agenda -> Automação).
4. Confirmação de que nenhum login/auth foi adicionado.
5. Mobile test 390px (Responsividade do Grid).
