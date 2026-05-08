## Rodada Plus 0 — Área "FlowEase Plus" (estrutura visual)

Objetivo: criar uma seção visual chamada **FlowEase Plus** dentro da rota `/agenda/acelera-ia`, agrupando recursos avançados em cards. Sem features novas, sem dados fake, sem login/auth, sem backend.

### Onde aparece

A seção será renderizada no topo da página `/agenda/acelera-ia`, **antes** do `AceleraIAPanel` atual, para não interferir no fluxo existente.

### Arquivos a alterar/criar

Criar:
- `src/components/acelera/plus/FlowEasePlusPanel.tsx` — wrapper da seção (título, subtítulo, grid de cards).
- `src/components/acelera/plus/PlusFeatureCard.tsx` — card reutilizável (ícone, título, descrição, status badge, estado disabled).
- `src/components/acelera/plus/OneClickTenPostsEntry.tsx` — card especial "1 Clique = 10 Posts" (ativo, mas só abre um diálogo informativo nesta rodada — sem geração).

Alterar:
- `src/routes/agenda.acelera-ia.tsx` — montar `<FlowEasePlusPanel />` acima do `<AceleraIAPanel />` dentro de um container responsivo.

Não tocar: `/home`, `/agenda`, `agenda.acelera-ia.galeria.tsx`, `agenda.acelera-ia.historico.tsx`, banco, edge functions, integrações.

### Cards (conteúdo)

```text
1. 1 Clique = 10 Posts        [Próxima implementação]   ATIVO (abre dialog)
2. Templates Estratégicos     [Em breve]                disabled
3. Studio de Marca            [Em breve]                disabled
4. Calendário Inteligente     [Em breve]                disabled
5. Trend Engine               [Em breve]                disabled
```

Subtítulo da seção: *"Recursos avançados para acelerar criação, marca e distribuição de conteúdo."*

### UX / Design

- Grid responsivo: 1 col mobile, 2 col tablet, 3 col desktop.
- Cards "Em breve" com `opacity-60`, cursor `not-allowed`, badge cinza.
- Card ativo com borda `primary/30` e badge âmbar "Próxima implementação".
- Usar tokens semânticos do design system (sem cores hardcoded).
- Ícones `lucide-react` (Zap, LayoutTemplate, Palette, CalendarRange, TrendingUp).
- Sem números, sem ROI, sem métricas.

### Comportamento do card ativo

Clique em "1 Clique = 10 Posts" → abre `AlertDialog` shadcn explicando que o recurso será liberado na próxima rodada. Nenhuma chamada a backend, nenhum mock de geração.

### Validação

1. `/agenda/acelera-ia` mostra a seção Plus no topo + AceleraIAPanel preservado abaixo.
2. `/home` e `/agenda` inalterados.
3. Mobile 390px: cards empilhados, legíveis.
4. Build OK.
5. Sem novas tabelas/migrations/secrets.