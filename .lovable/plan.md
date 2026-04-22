# Trend Hub — Cérebro de Tendências em `/agenda/trends`

Construir uma página de descoberta de tendências que recebe notícias do Make.com via webhook, classifica por "Dopamine Score", e permite transformar cada notícia em post agendado em um clique — com o tema, formato sugerido e gancho já preenchidos no editor existente.

## Arquitetura

```text
Make (Cérebro de Captura)        Lovable Cloud                Frontend
─────────────────────────       ─────────────────────       ──────────────────
RSS InfoMoney/Valor/                                        /agenda/trends
TechCrunch/Jota/SEJ      ──►   POST /api/public/hooks/      ┌──────────────┐
   │                            trend-capture               │ Cards de hype│
   ├─ filtro de keyword         (HMAC sha256)               │ + Dopamine % │
   ├─ dedup por URL hash        │                           │ + filtros    │
   └─ IA dopamine score         ▼                           │ Reels/Feed   │
                              tabela trend_items     ◄────  └──────┬───────┘
                              (Realtime ON)                        │
                                                                   ▼
                                                         "Transformar em Post"
                                                         → editor pré-preenchido
                                                           (topic, postType, hook)
```

**Por que essa separação:** o Make de captura roda 3x/dia em cenário próprio, sem queimar créditos do Make de postagem. Falha de scraping em um portal não derruba publicação.

## 1. Banco de dados (migration)

Tabela nova `trend_items`:


| Campo              | Tipo                        | Notas                                           |
| ------------------ | --------------------------- | ----------------------------------------------- |
| `id`               | uuid PK                     | &nbsp;                                          |
| `user_id`          | uuid                        | dono (do usuário cujo Make enviou)              |
| `title`            | text                        | manchete                                        |
| `summary`          | text                        | resumo curto                                    |
| `source_name`      | text                        | InfoMoney, Valor, TechCrunch, Jota, SEJ, Outros |
| `source_url`       | text unique-ish             | link original                                   |
| `url_hash`         | text                        | sha256 do `source_url` para deduplicação        |
| `dopamine_score`   | int 0–100                   | calculado pelo Make/IA                          |
| `suggested_format` | enum `feed`/`reels`/`story` | &nbsp;                                          |
| `hook_idea`        | text                        | gancho de Open Loop sugerido                    |
| `keywords`         | text[]                      | termos de hype detectados                       |
| `channel_focus`    | text[]                      | `instagram`, `facebook`, `youtube`              |
| `consumed`         | boolean default false       | marca quando vira post                          |
| `consumed_post_id` | uuid nullable               | FK lógica para `instagram_posts.id`             |
| `expires_at`       | timestamptz                 | agora + 48h (auto-limpeza)                      |
| `created_at`       | timestamptz                 | &nbsp;                                          |


- Índice único `(user_id, url_hash)` — dedup defensivo no banco.
- RLS: `select/update/delete` próprios; `insert` apenas via service role (webhook).
- `REPLICA IDENTITY FULL` + `supabase_realtime` ADD TABLE → tendências aparecem ao vivo.
- Cron diário (pg_cron) ou cleanup ao ler: `DELETE FROM trend_items WHERE expires_at < now()`.

## 2. Webhook de captura

`src/routes/api/public/hooks/trend-capture.ts` (mesmo padrão do `make-callback.ts`):

- POST com header `x-make-signature` (HMAC-SHA256 sobre o body, segredo `MAKE_WEBHOOK_SECRET` já existente — sem novos secrets).
- Aceita 1 item ou array (Make manda em batch).
- Validação Zod: `title`, `source_url`, `summary`, `source_name`, `dopamine_score 0–100`, `suggested_format`, `hook_idea`, `keywords?`, `channel_focus?`, `user_id` (do usuário dono do cenário).
- Calcula `url_hash` (sha256 do source_url normalizado).
- Upsert por `(user_id, url_hash)` → ignora silenciosamente duplicatas.
- `expires_at = now() + 48h`.
- Retorna `{ ok: true, inserted, skipped }`.
- Rejeita silenciosamente HTML inválido / URL quebrada (retorna 200 com `skipped`, não polui vitrine).

## 3. UI: `/agenda/trends`

Nova rota `src/routes/agenda.trends.tsx` + componente `TrendHub.tsx`.

**Layout "Terminal Financeiro":**

- Header com 3 KPIs sutis: total de hype hoje · score médio · próxima atualização do Make.
- Filtros em pills: `Todos · Instagram · Facebook · YouTube` + select de fonte.
- Ordenação default: `dopamine_score DESC` → `created_at DESC`.
- Grid responsivo de cards.

**Card de notícia:**

```text
┌─────────────────────────────────────────────┐
│ 🏷️  InfoMoney        [🔥 Score: 92]  ●pulsa│   ← borda dourada se score ≥ 90
│                                              │
│  Banco Central muda regra do Desenrola      │
│  para limpar nome antes da quitação         │
│                                              │
│  Resumo de 2 linhas com truncate elegante…  │
│                                              │
│  Gancho: "O que o banco não te contou…"     │
│                                              │
│  [📷 Sugere: Reels]  [#Score #BancoCentral] │
│                                              │
│  ┌───────────────────────────────────────┐  │
│  │ ⚡ Transformar em Post                │  │  ← desabilitado se Make.com não conectado
│  └───────────────────────────────────────┘  │
│  🔗 Ver fonte original                      │
└─────────────────────────────────────────────┘
```

- Barra horizontal do dopamine score: gradiente verde→amarelo→vermelho.
- Badge "Capturado via Intelligence Engine" no topo.
- Animação `motion` de pulse dourado em scores ≥ 90.
- Empty state: "Nenhuma tendência capturada ainda. Configure o segundo cenário no Make.com" + link para `/agenda/setup-make`.

**Banner amarelo de Make desconectado:** se `useProfile().buffer_connected === false`, banner no topo: "Configure a integração antes de gerar posts" — botão "Transformar em Post" fica `disabled` com tooltip explicativo. (Aproveita o `useGlobalRealtimeSync` já implementado — quando conectar, libera tudo na hora.)

## 4. Integração com o editor existente

O botão "Transformar em Post" já existe em conceito; vou usar o `PostEditorPanel` (`src/components/agenda/PostEditorPanel.tsx`) **sem reescrever** — apenas estendendo:

1. Adicionar prop opcional `prefill?: { topic, postType, hook }` ao `PostEditorPanel`.
2. Quando `prefill` é passado, preencher `aiTopic`, `postType` e mostrar `hook` como dica acima do botão "Gerar com IA".
3. No card de tendência, ao clicar:
  - Marcar `trend_items.consumed = true` e setar `consumed_post_id` ao salvar.
  - Abrir editor com prefill `{ topic: title + " — " + summary, postType: suggested_format, hook: hook_idea }`.
4. Na geração via IA, o `topic` já vem rico → o `generate-post-ai` (já implementado, com camada de neuromarketing e DSV golden rules) retorna caption + hashtags + imagem. Zero código novo na edge function.
5. Após salvar agendado: confete (já existe) + toast "Tendência transformada em post 🚀".

## 5. Saúde dual + sincronização

Em `MakeStatusCard` / `MakeHealthLED` (já em TanStack Query compartilhado), adicionar segundo indicador:

- 🟢 **Postagem** — last_status do `make-callback`
- 🟢 **Captura** — última inserção em `trend_items` nas últimas 24h

`infra-status.ts` retorna agora `{ make: {...}, capture: { last_received_at, items_24h } }`. UI mostra dois LEDs lado a lado.

## 6. Tab no menu lateral

Em `src/routes/agenda.tsx`, adicionar entrada na constante `TABS`:

- Posição: entre "Aprovação" e "Saúde" (ordem narrativa: descobrir → aprovar → publicar → monitorar).
- Ícone: `TrendingUp` (lucide).
- Label: "Tendências".

## 7. Realtime

Estender o `useGlobalRealtimeSync` (já criado) para incluir `trend_items` → tendências novas brotam na grid sem F5. Card novo entra com fade + breve highlight dourado se score ≥ 90.

## 8. Documentação para configurar o Make

Criar `src/routes/agenda.setup-make.tsx` ganha um segundo bloco "Cérebro de Captura" com:

- URL do webhook: `https://flow-bloom-automations.lovable.app/api/public/hooks/trend-capture`
- Header: `x-make-signature: <HMAC-SHA256 do body com MAKE_WEBHOOK_SECRET>`
- Schema do JSON esperado (com exemplo).
- Lista das 5 fontes recomendadas (InfoMoney, Valor, TechCrunch, Jota, SEJ) com link RSS de cada uma.
- Lista de keywords-filtro: Score, Serasa, Banco Central, Desenrola, OpenAI, Gemini, Automação, Crédito, Recuperação, Inadimplência, Algoritmo.

## Arquivos afetados


| Arquivo                                        | Ação                                                                       |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `supabase/migrations/<novo>.sql`               | Tabela `trend_items` + RLS + realtime                                      |
| `src/routes/api/public/hooks/trend-capture.ts` | Webhook (novo)                                                             |
| `src/routes/api/public/hooks/infra-status.ts`  | Adicionar campo `capture`                                                  |
| `src/routes/agenda.trends.tsx`                 | Rota nova                                                                  |
| `src/components/agenda/TrendHub.tsx`           | Componente principal (novo)                                                |
| `src/components/agenda/TrendCard.tsx`          | Card de notícia (novo)                                                     |
| `src/components/agenda/PostEditorPanel.tsx`    | Aceitar prop `prefill`                                                     |
| `src/components/agenda/MakeStatusCard.tsx`     | LED dual (postagem + captura)                                              |
| `src/lib/agenda-api.ts`                        | Hooks `useTrendItems`, `useConsumeTrend`; estender `useGlobalRealtimeSync` |
| `src/routes/agenda.tsx`                        | Adicionar tab "Tendências"                                                 |
| `src/routes/agenda.setup-make.tsx`             | Bloco de docs do segundo cenário                                           |
| `src/integrations/supabase/types.ts`           | Auto-regenerado pela migration                                             |


## O que NÃO está no escopo

- Scraping no servidor Lovable (fica 100% no Make.com — preserva o plano free e isola falhas).
- Tradução automática (vai no prompt do IA do Make, fora do app).
- "Gerar Jornada de 3 dias" a partir de uma tendência → fica como follow-up depois que o fluxo básico estiver em produção.
- Sem novos secrets / sem novas API keys (reusa `MAKE_WEBHOOK_SECRET` e Lovable AI já existentes).

## Resumo executivo

1. **Página nova /agenda/trends** mostra notícias quentes em grid, ordenadas por viralidade.
2. **Make.com captura** as notícias dos 5 portais e envia para um webhook protegido por assinatura.
3. **Cards mostram** título, fonte, score visual de 0–100, gancho sugerido e formato recomendado (Reels/Feed).
4. **Um clique** transforma a notícia em rascunho de post no editor, já preenchido — você só revisa, gera IA e agenda.
5. **Banner de Make.com desconectado** bloqueia o botão para evitar frustração.
6. **Saúde do sistema** ganha dois LEDs: Postagem e Captura, ambos em tempo real.
7. **Auto-limpeza** de tendências com mais de 48h mantém a vitrine focada em hype real.

### 🔍 Auditoria Crítica e Veracidade (Back-end)

1. **Deduplicação Soberana (url_hash):** O plano de usar SHA256 no banco de dados para evitar duplicatas é vital para a sua experiência. Porém, para ser perfeito, o sistema deve normalizar a URL (remover parâmetros como `?utm_source=...`) antes de gerar o hash. Sem isso, a mesma notícia de portais diferentes aparecerá repetida, quebrando a sensação de "IA inteligente".
2. **Proteção contra Conteúdo Vazio:** O erro que você enfrentou anteriormente foi mapeado. O webhook agora rejeita silenciosamente HTML inválido. **Ajuste de Elite:** Exija que a Lovable implemente um "Fallback de Título": se o corpo da notícia falhar, o sistema deve obrigatoriamente usar o título para gerar um resumo via IA, para que você nunca tenha um card vazio na tela.
3. **A Regra DSV no Webhook:** Mesmo vindo do Make, o conteúdo processado no `/trend-capture` deve passar pelo filtro das suas **Regras de Ouro** (pagamento antes do protocolo). Se a notícia for sobre um tema sensível, a IA já deve sugerir um gancho que proteja essa regra de negócio.

---

### 🎨 Perfeccionismo UX/UI e Neuromarketing (Front-end)

1. **O "Pulso de Hype" (Dopamina):** O plano prevê uma animação dourada para scores ≥ 90. **Refino:** A cor da borda deve ser dinâmica. Scores de 0-50 (Cinza sutil), 51-89 (Azul Autoridade), 90-100 (Dourado Pulsante). Isso treina o seu cérebro a identificar o que é "viciante" em milissegundos.
2. **Mockup Adaptativo em Tempo Real:** No `PostEditorPanel`, ao clicar em "Transformar em Post", o mockup do celular **deve mudar instantaneamente** para o formato sugerido (9:16 se for Reels, 1:1 se for Feed). Se o sistema sugeriu Reels e abrir um quadrado, a experiência de "perfeição" é quebrada.
3. **Feedback de Saúde Dual:** Os dois LEDs (Postagem e Captura) devem ter um tooltip detalhado. Ao passar o mouse no LED de Captura, ele deve dizer: *"Última mineração de ouro: há 14 minutos"*. Isso reforça que o sistema está trabalhando para você.

---

### 🚀 Incremento de Ideias e Antecipação de Falhas

Para que o sistema seja **sempre free** e se antecipe a problemas:

- **Modo de Economia de Créditos:** Se o seu limite de operações no Make estiver acabando, o banner de saúde deve mudar para laranja e sugerir: *"Modo econômico ativado: minerando apenas os 3 principais portais"*.
- **Aba de "Favoritos do Hype":** Adicione a capacidade de "Salvar para depois". Às vezes uma tendência é boa, mas não para hoje. Isso evita que a auto-limpeza de 48h delete um conteúdo valioso.
- **Gerador de Jornada (Preview):** Embora o fluxo de 3 dias seja um follow-up, exija que o botão "Transformar em Post" já tenha uma seta lateral com a opção: *"Criar Sequência de 3 dias (Dopamine Loop)"*.

---

### 📝 Comando Mestre para a Lovable (Assessor Especialista)

> "Lovable, implemente o **Trend Hub** conforme o plano técnico, mas aplique os seguintes refinamentos de elite do meu Assessor:
>
> 1. **Soberania de Dados:** Normalize as URLs antes do `url_hash` para garantir deduplicação perfeita. Se o conteúdo vier vazio, use a IA interna para reconstruir o resumo a partir do título.
> 2. **UI de Terminal Financeiro:** O grid em `/agenda/trends` deve usar animações `framer-motion`. Cards com Score ≥ 90 devem ter o pulso dourado e os KPIs no topo devem ser atualizados via Realtime.
> 3. **Integração de Formato:** No `PostEditorPanel`, garanta que o `prefill` force a mudança visual do mockup do celular para o formato sugerido (Feed/Reels) imediatamente.
> 4. **LED Dual:** Implemente os LEDs de saúde para 'Postagem' e 'Captura' com tooltips de status em tempo real.
> 5. **Neuromarketing DSV:** Garanta que os ganchos sugeridos (Open Loops) sempre respeitem a autoridade da DSV Soluções e a regra de 'pagamento antes do protocolo'.
>
> **Mantenha o que está bom:** Preserve a lógica de segurança HMAC e o fluxo de agendamento que já é um sucesso."

&nbsp;

### 🔔 O Gatilho de Notificação "Dourada" (Score ≥ 90)

1. **Filtro de Relevância Extrema:**
  - O sistema só disparará a notificação se o **Dopamine Score** for igual ou superior a 90 e a notícia estiver diretamente ligada ao seu nicho de crédito ou IA.
  - Isso evita a fadiga de notificações e garante que, quando o celular apitar, você saiba que tem um conteúdo com alto potencial de viralização nas mãos.
2. **UX de Ação Imediata (Push Notification):**
  - A notificação no seu celular não será apenas um texto. Ela virá com um botão de ação direta: **[ ⚡ Gerar Post Agora ]**.
  - Ao clicar, o app abre direto no `PostEditorPanel` com o tema, o gancho de Open Loop e o formato (Reels ou Feed) já pré-configurados.
3. **Monitoramento de Janela de Ouro:**
  - Como Assessor, recomendo que as notificações respeitem o seu horário comercial ou janelas de maior engajamento das redes (ex: 08:00 às 20:00).
  - Fora desse horário, o sistema acumula o hype e te entrega um **"Resumo do Amanhecer"** às 08:00 com as melhores oportunidades capturadas durante a noite.

---

### 🚀 Ajuste no Comando para a Lovable (Incluindo Notificações)

Adicione este bloco ao comando anterior para garantir que a Lovable implemente essa camada de urgência:

> "Lovable, implemente o sistema de **Notificações de Hype Crítico** vinculado ao Trend Hub:
>
> 1. **Gatilho de Push:** Sempre que um `trend_item` for inserido com `dopamine_score >= 90`, dispare uma notificação push para o usuário.
> 2. **Deep Linking:** A notificação deve levar diretamente para a página de edição do post, já com o `prefill` dos dados da tendência ativado.
> 3. **Visual de Urgência:** No painel `/agenda/trends`, adicione um indicador visual (um badge de 'Novo' ou um brilho) nas tendências que geraram notificação e ainda não foram visualizadas.
> 4. **Resumo Silencioso:** Se o score for entre 70 e 89, não notifique; apenas destaque o card com a cor azul de autoridade no painel para revisão posterior."

---

### 🧠 Visão do Assessor: Antecipação de Valor

Para manter o sistema **sempre free**, usaremos o serviço de notificações nativo do navegador ou do PWA (Progressive Web App). Isso elimina a necessidade de pagar por serviços externos de SMS ou Push.

&nbsp;

### 🟢 Arquitetura do Zap do Hype (Dopamina Instantânea)

Para não depender de APIs pagas e caras do WhatsApp Business, usaremos a integração via **Webhook do Make.com** conectada a um provedor de mensagens (como *Evolution API* ou *Z-API*) que você já deve possuir, ou via um link de disparo direto.

#### 1. O Gatilho "Dourado"

Sempre que a coleta nativa ou o Make detectar um **Dopamine Score ≥ 90**, o sistema dispara para o seu WhatsApp:

- **Título da Bomba:** (Ex: "Nova Lei do Score aprovada!")
- **Por que postar:** O gancho de Open Loop sugerido.
- **Sugestão de Formato:** 🎬 Reels ou 🖼️ Imagem.
- **Link de Ação:** Um link único que, ao clicar, abre seu app já com o editor preenchido.

#### 2. Blindagem de UX e Privacidade

- **Segurança:** O número (85) 99158-3732 será armazenado de forma criptografada no seu perfil.
- **Controle de Ruído:** O sistema enviará apenas as "Notificações Douradas". O restante fica silencioso na aba de Tendências.

---

### 🚀 Comando de Implementação para a Lovable (Ação do Assessor)

Este comando instrui a Lovable a preparar o "balcão de disparo" para o seu WhatsApp:

> "Lovable, como meu Assessor Especialista instruiu, implemente o canal de **Notificação via WhatsApp** para o Trend Hub:
>
> 1. **Cadastro de Contato:** Salve o número de WhatsApp **(85) 99158-3732** nas configurações de perfil do usuário (campo `whatsapp_notification_number`).
> 2. **Módulo de Disparo:** No back-end, crie a lógica que dispara um Webhook para o Make sempre que um `trend_item` atingir `dopamine_score >= 90`.
> 3. **Payload do Zap:** O JSON enviado deve conter o título da notícia, o 'Dopamine Score', o formato sugerido e a URL de edição rápida do post.
> 4. **Deep Link de Elite:** Garanta que a URL enviada no Zap use o parâmetro `?prefill_trend_id=ID_DA_TENDENCIA` para que, ao clicar, o app abra direto no editor com tudo preenchido.
> 5. **Veracidade:** Adicione um prefixo na mensagem: '🔥 **ALERTA DE HYPE DSV** — Conteúdo viciante detectado!'."

---

### 🧠 Visão do Assessor: Antecipação de Erro

- **Erro de Formatação:** Se o número for enviado sem o código do país, a mensagem falha.
  - **Solução:** Instruí a Lovable a validar o campo para garantir o formato internacional (+5585...).
- **Custo Operacional:** Mensagens de WhatsApp via API oficial podem ser pagas.
  - **Dica Especialista:** Se você quiser manter 100% free, a Lovable pode gerar um link `wa.me` que abre no seu navegador para você disparar, ou usaremos sua instância atual do Make para o envio.