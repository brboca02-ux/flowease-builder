

# Onde estão os rascunhos hoje (e o que falta)

## Resposta direta

Hoje **não existe uma aba dedicada "Rascunhos"** na agenda. Os posts em rascunho aparecem espalhados pelo app, sem um lugar único para revisá-los:

| Onde | O que mostra |
|---|---|
| **Calendário** (`/`) | Cada dia mostra todos os posts; rascunhos aparecem com badge cinza "📝 Rascunho" no `PostStatusBadge`. |
| **Painel lateral** (`SidebarNotes`) | Apenas o **contador** de rascunhos do mês ("📝 Rascunhos: N"), sem clique para filtrar. |
| **Hoje** (`/agenda/hoje`) | Lista posts do dia, incluindo rascunhos, sem separação. |
| **Aprovação** (`/agenda/aprovacao`) | Apenas posts em `awaiting_confirmation`, **não** rascunhos. |
| **MonthGrid** | Rascunhos têm prioridade baixa de cor de fundo, então ficam quase invisíveis quando há outros status no mesmo dia. |

A rota `/` aceita `?status=draft` no URL (definido em `src/routes/index.tsx`), mas **não há UI** que aplique esse filtro — só funciona digitando na barra de endereços.

## O que proponho

Tornar os rascunhos descobríveis via dois caminhos complementares:

### 1. Filtro de status visível no calendário
No header do `AgendaPlanner`, adicionar um pequeno seletor de chips ("Todos / Rascunho / Agendado / Publicado / Erro") que escreve em `?status=` da rota `/`. O filtro já existe no schema — falta só o controle.

### 2. Contador clicável no `SidebarNotes`
Tornar a linha "📝 Rascunhos: N" um link que navega para `/?status=draft`, levando o usuário direto ao calendário filtrado.

### 3. (Opcional) Aba "Rascunhos" no menu da agenda
Adicionar `/agenda/rascunhos` ao `TABS` em `src/routes/agenda.tsx` com ícone `FileEdit`, listando todos os posts em `draft` ordenados por `updated_at`, com ações rápidas: **Editar**, **Agendar agora**, **Excluir**, **Duplicar**. Reutiliza `useDrafts()` que já existe em `src/lib/agenda-api.ts`.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/components/agenda/AgendaPlanner.tsx` | Adicionar chips de filtro de status que leem/escrevem `Route.useSearch()`. |
| `src/components/agenda/SidebarNotes.tsx` | Transformar contador "Rascunhos" em `<Link to="/" search={{ status: "draft" }}>`. |
| `src/components/agenda/MonthGrid.tsx` e `DayTimeline.tsx` | Respeitar o filtro `status` ao renderizar células. |
| `src/routes/agenda.rascunhos.tsx` *(novo, opcional)* | Lista dedicada usando `useDrafts()`. |
| `src/routes/agenda.tsx` | Adicionar tab "Rascunhos" ao array `TABS` (se opcional aprovado). |

Sem migrations, sem novas dependências, sem mudanças no backend. `useDrafts()` já existe e está pronto para uso.

## Pergunta para você decidir

Quer só os itens **1 + 2** (filtro + atalho no contador, mais leve) ou também o **3** (aba dedicada "Rascunhos" com listagem própria e ações em massa)?

