

# Agenda Visual em Linha do Tempo + Acesso sem Login

Reorganização total da experiência para ficar **visual primeiro**: a Agenda vira a página principal (sem tela de login), com layout estilo "calendário planner" da imagem 1, e ao clicar num dia abre um painel rico estilo "página de recursos" da imagem 2 com prévia do post, status e melhorias.

## 1. Remover login obrigatório

- Tela `/login` é apagada e a `useRequireAuth` deixa de redirecionar.
- Backend continua funcionando porque criamos uma **sessão anônima automática**: na primeira visita, `AuthProvider` chama `supabase.auth.signInAnonymously()` se não houver sessão. RLS continua válida (cada navegador = um `user_id` próprio). Sem fricção, sem perder o backend.
- Botão discreto "Salvar progresso (criar conta)" no header — opcional, converte sessão anônima em conta real depois (`linkIdentity`).
- Configuração: ativar "Anonymous sign-ins" nas configs de auth via migration.

## 2. Nova rota raiz: Agenda como página principal

```text
/                  → Agenda (calendário planner — antiga /agenda)
/fluxos            → Editor visual de workflows (antiga /)
/agenda/hoje, /agenda/templates, /agenda/health, /agenda/settings  ← preservadas
/login             → REMOVIDA
```

Header global ganha 2 abas grandes:

```text
[ 📅 Agenda ]  [ 🔀 Fluxos ]
```

## 3. Calendário Planner (novo `AgendaPlanner.tsx`) — visual da imagem 1

Substitui a grade semanal atual (`agenda.index.tsx`). Layout:

```text
┌──────────────────────────────────────────────────────────────────┐
│  Outubro 2025          [‹]  Hoje  [›]      [+ Novo post] [Gerar] │
├─────────┬────────────────────────────────────────────────────────┤
│         │  Dom  Seg  Ter  Qua  Qui  Sex  Sab                     │
│  Notas  │  ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐                          │
│ ┌─────┐ │  │28││29││30││ 1││ 2││ 3││ 4│   ← dias do mês (grid 6×7)│
│ │     │ │  │  ││  ││  ││🟡││  ││🟢││  │     com chips coloridos  │
│ │     │ │  └──┘└──┘└──┘└──┘└──┘└──┘└──┘     por status do post   │
│ │     │ │  ...                                                   │
│ └─────┘ │                                                        │
│         │                                                        │
│ Legenda │                                                        │
│ 🟡 Rascunho                                                      │
│ 🟢 Agendado                                                      │
│ 🟣 No Buffer                                                     │
│ 🔵 Publicando                                                    │
│ ✅ Publicado                                                     │
│ 🔴 Erro                                                          │
└─────────┴────────────────────────────────────────────────────────┘
```

- **Painel lateral esquerdo** (320px): bloco "Notas" (textarea persistido em `profiles.notes`, novo campo) + Legenda colorida + mini-stats ("12 agendados esta semana · 3 rascunhos").
- **Grid principal**: 6 linhas × 7 colunas (mês completo). Cada célula:
  - Número do dia grande no canto.
  - Background gradiente sutil colorido por status dominante (gradiente vermelho/laranja/verde como no mockup) — calculado a partir dos posts do dia.
  - Até 3 chips empilhados com status + emoji + título curto. Mais que isso: "+N".
  - Dia atual: borda gradiente animada.
  - Dias fora do mês: opacidade 40%.
- **Linha do tempo do dia (ao clicar)**: a célula expande inline mostrando uma **linha horizontal** dos posts do dia ordenados por hora, cada um como mini-card clicável (atende o pedido "todos os arquivos programados estarão em uma linha").

## 4. Painel de detalhe rico (estilo imagem 2)

Quando o usuário clica num post da linha do tempo, abre o **PostDetailPanel** (Sheet à direita, 600px), reformulado para parecer a "página de recursos":

```text
┌─ PÁGINA DO POST ──────────────────────── 🟡 Rascunho ──┐
│  ┌──────────────────┐    [Tipo ▾]  [Hora ▾]            │
│  │                  │    🌈 Status: Agendado            │
│  │   PREVIEW IG     │    📅 14/Jan 08:00 BRT           │
│  │   (mídia 1:1)    │    ⭐ Score: 78/100              │
│  │                  │    ⏱  Próx ação: enviar p/Buffer │
│  └──────────────────┘                                   │
│                                                         │
│  TÍTULO DO POST                                         │
│  ─────────────────────────────                          │
│  Legenda completa aqui em destaque com tipografia bold  │
│  e emoji-friendly...                                    │
│                                                         │
│  #hashtag #automacao #marketing                         │
│                                                         │
│  💡 Melhorias sugeridas (3)                             │
│  ┌─────────────────────────────────────────────────┐   │
│  │ ⚠ Legenda curta — adicione CTA no final         │   │
│  │ ✨ Hashtags: misture nicho + amplas (5+5)       │   │
│  │ 📐 Vídeo Reels deve ser 9:16, está 1:1          │   │
│  └─────────────────────────────────────────────────┘   │
│                                                         │
│  TIMELINE DE STATUS                                     │
│  ✓ Criado     ✓ Score OK   ○ Buffer   ○ Publicado      │
│  ────●────────●────────────○──────────○                │
│                                                         │
│  [Editar legenda] [Trocar mídia] [✨ IA] [Publicar agora] │
└─────────────────────────────────────────────────────────┘
```

Diferenças vs. `PostEditorPanel` atual:
- **Modo leitura visual primeiro** com botão "Editar" para entrar em modo edição (campos atuais).
- **Preview Instagram-like** grande no topo (1:1 com legenda truncada estilo IG).
- **Card de melhorias automáticas** baseado em `quality-score.ts` + `media-validation.ts` já existentes (regras: caption_length, hashtag_mix, aspect_ratio, schedule_conflict).
- **Timeline visual horizontal** dos status (`PostTimeline` atualizado para horizontal com nodes).
- **Badge de próxima ação** ("Em 4h será enviado pro Buffer").

## 5. Status visuais aprimorados

Cada status ganha **cor + ícone + descrição curta** num único componente `StatusChip`:

| Status | Cor | Ícone | Texto curto |
|---|---|---|---|
| draft | cinza | 📝 | "Rascunho" |
| scheduled | verde | 📅 | "Agendado p/ {hora}" |
| publishing | azul pulsante | ⚡ | "Publicando agora" |
| sent_to_buffer | roxo | 📤 | "No Buffer" |
| awaiting_confirmation | âmbar | ⏳ | "Aguardando IG" |
| posted | verde escuro | ✅ | "Publicado" |
| error | vermelho | ⚠️ | "Erro: {motivo curto}" |
| unknown | laranja | ❓ | "Verificando..." |

Hover em qualquer chip → tooltip com explicação completa + ação ("Tentar novamente" se erro).

## 6. Backend para o primeiro post (já em pé)

O backend **já está pronto** — só faltam ajustes pequenos:

- ✅ Tabela `instagram_posts` com RLS por `user_id`.
- ✅ Bucket `post-media` para upload.
- ✅ Edge functions: `generate-post-ai` (IA), `publish-post` (publica), realtime ativo.
- 🆕 **Habilitar anonymous sign-in** (migration auth config).
- 🆕 Adicionar coluna `notes text` em `profiles` para o bloco de notas lateral.
- 🆕 Função SQL `compute_day_status(date)` para o gradiente de cor dominante por dia (otimização).

Fluxo do primeiro post (funciona end-to-end hoje):
1. Usuário abre `/` → sessão anônima criada → vê calendário vazio.
2. Clica num dia → "Novo post" → painel abre.
3. Sobe imagem (vai pro bucket `post-media`).
4. Escreve legenda OU clica "✨ IA" (chama `generate-post-ai`).
5. Salva como agendado → `instagram_posts` com `status=scheduled`.
6. Quando chegar a hora, cron já existente (`cron-process-scheduled`) envia pro Buffer.
7. Realtime atualiza o chip no calendário em tempo real.

## 7. Arquivos novos / alterados

```text
NOVOS:
+ src/routes/index.tsx                           (substitui — vira AgendaPlanner)
+ src/routes/fluxos.tsx                          (move o editor de workflow pra cá)
+ src/components/agenda/AgendaPlanner.tsx        (calendário mensal estilo planner)
+ src/components/agenda/MonthGrid.tsx            (grid 6×7 com chips)
+ src/components/agenda/DayTimeline.tsx          (linha horizontal de posts do dia)
+ src/components/agenda/PostDetailPanel.tsx      (painel rico estilo imagem 2)
+ src/components/agenda/StatusChip.tsx           (chip unificado com tooltip)
+ src/components/agenda/SuggestionsCard.tsx      (melhorias automáticas)
+ src/components/agenda/SidebarNotes.tsx         (bloco de notas + legenda)
+ src/components/agenda/StatusTimelineHorizontal.tsx
+ supabase/migrations/...add_notes_anonymous.sql
    - profiles.notes text
    - habilita anonymous sign-ins (via auth config)

ALTERADOS:
~ src/lib/auth.tsx                               (anônimo automático, sem useRequireAuth)
~ src/routes/agenda.tsx                          (header com 2 abas Agenda/Fluxos)
~ src/routes/agenda.index.tsx                    (redireciona p/ "/" — vira fallback)
~ src/components/agenda/PostStatusBadge.tsx      (delegado pro novo StatusChip)
~ src/components/agenda/PostTimeline.tsx         (variant horizontal grande)

REMOVIDOS:
- src/routes/login.tsx
```

## 8. Fora de escopo (consciente)

- **Conversão de sessão anônima → conta real** com merge de dados — fica como botão "Salvar progresso" sem fluxo de migração de posts (próxima iteração).
- **Drag-and-drop de posts entre dias** no calendário mensal — entrega visual primeiro, drag fica para depois.
- **Mobile** — calendário planner continua otimizado pra desktop (≥1024px), mobile vê lista vertical simples.
- **Visualização ano inteiro** — só mês corrente por enquanto.

## Ordem de execução

1. Migration: anonymous auth + `profiles.notes`.
2. Refatorar `auth.tsx` (anônimo automático).
3. Mover editor de workflow `/` → `/fluxos`.
4. Criar `AgendaPlanner` + `MonthGrid` em `/`.
5. Criar `DayTimeline` + `PostDetailPanel` + `StatusChip` + `SuggestionsCard`.
6. Remover `/login` e referências.
7. Testar fluxo: abrir → criar post → agendar → publicar.

