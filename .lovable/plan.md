# Blindagem do Auto-Pilot + Editor Visual de Aprovação

Dois eixos paralelos: (A) tornar a publicação à prova de bala mesmo com você offline; (B) reformar a tela de Aprovação para mockup Instagram com geração de imagem.

---

## A. Persistência e blindagem da publicação

### A1. Confirmação: o Vigia já roda 100% no servidor

O `publish-due-posts` já é uma rota servidor disparada por `pg_cron` a cada 1 minuto (sem dependência de browser/sessão). Nada a mudar — vou apenas adicionar uma seção "Como funciona" no card de saúde para tornar isso visível pra você.

### A2. Webhook persistente no banco (não no localStorage)

Hoje a URL do Make fica salva em `localStorage` (`STORAGE_KEY = "make_webhook_url"`). Isso some se você limpar cache ou trocar de dispositivo.

**Mudança:** salvar/ler de `user_credentials` (provider=`webhook`, label=`make_primary`, `is_valid=true`) com fallback ao secret global. Adicionar campo opcional para **webhook de backup** (`label=make_backup`).

### A3. Pré-flight ping com fallback automático para webhook de backup

No `processPost`, antes do POST real:

1. Resolve **primary** + **backup** webhooks de `user_credentials`
2. Se primary retornar `410 Gone` (ou `404`), tenta uma **2ª validação** (descarta instabilidade) → se confirmar, marca `is_valid=false` no primary, dispara o backup, e cria evento `webhook_failover` em `post_events`
3. Se ambos falharem → segue lógica de retry existente

### A4. Heartbeat diário (24h) + status semáforo

Novo cron `make-heartbeat-daily` (`0 9 * * *`) que faz POST `{type:"ping"}` em cada webhook salvo. Resultado grava em `system_metrics` com `function_name='make_heartbeat'`.

UI no `MakeHealthLED`:

- 🟢 **Verde**: heartbeat OK nas últimas 24h E posts saindo
- 🟡 **Amarelo**: sem postagens há 3+ dias OU heartbeat sem resposta há 24-48h
- 🔴 **Vermelho**: webhook 410 detectado OU heartbeat falhou >48h

### A5. Log de erros silencioso para `system_metrics`

O publisher já grava em `post_events`. Vou adicionar agregação sincronizada: cada falha incrementa `system_metrics` (hora atual, `total_attempts`, `total_error`, `top_error_codes` com contagem por código). Garante que ao logar de manhã você vê: "3 falhas nas últimas 24h: 2× WEBHOOK_TIMEOUT, 1× MEDIA_EXPIRED".

### A6. Cadeado 🔒 na URL do webhook

No `MakeIntegrationForm`, o input fica readonly por padrão com ícone 🔒. Clicar abre confirmação "Destravar para edição?" → modo edit por 60s, depois trava de novo. Evita troca acidental.

---

## B. Editor visual de aprovação (mockup Instagram)

### B1. Substituir `ApprovalCard` por `<InstagramMockupEditor />`

Layout 60/40 desktop, stack no mobile (viewport atual 949px usa lado-a-lado):

```text
┌──────────── Card Glassmorphism (azul/dourado) ────────────┐
│ ┌─────────────────────┐  ┌─────────────────────────────┐  │
│ │  📱 MOCKUP IG (60%) │  │  📝 EDITOR (40%)            │  │
│ │  [Avatar @handle]   │  │  Categoria · Termômetro Hype│  │
│ │  ┌───────────────┐  │  │                             │  │
│ │  │ IMAGEM        │  │  │  [Textarea legenda]         │  │
│ │  │ (1080×1080    │  │  │                             │  │
│ │  │  ou 1080×1350)│  │  │  [Hashtags chips editáveis] │  │
│ │  └───────────────┘  │  │                             │  │
│ │  ❤ 💬 ✈ · curtidas │  │  📅 Agendado para…          │  │
│ │  @user legenda...   │  │  ┌─────────────────────────┐│  │
│ │                     │  │  │ ✨ Gerar imagem com IA  ││  │
│ │                     │  │  │ 📤 Upload manual        ││  │
│ │                     │  │  │ 🔄 Regenerar imagem     ││  │
│ │                     │  │  └─────────────────────────┘│  │
│ │                     │  │  [✓ Aprovar e Agendar]      │  │
│ └─────────────────────┘  └─────────────────────────────┘  │
└────────────────────────────────────────────────────────────┘
```

### B2. Geração de imagem via Lovable AI (gratuito)

Nova edge function `generate-post-image`:

- Input: `post_id` + `style_hint`
- Lê `user_content_profile` (paleta azul/dourado, tom de voz, nicho)
- Prompt para `google/gemini-2.5-flash-image` (Nano Banana — grátis no LOVABLE_API_KEY) com instrução: "1080×1350, identidade DSV, paleta azul #1E3A8A + dourado #C9A84C, sem texto sobreposto"
- Salva base64 em `ai_media_cache` + bucket `post-media/{user_id}/{post_id}.png`
- Atualiza `instagram_posts.media_url` e `media_type='image/png'`

### B3. Validação pré-aprovação (Pre-Flight Check)

Reusa `src/lib/media-validation.ts` (já existe — valida magic bytes, dimensão mín 1080px, proporção 1:1/4:5/1.91:1). Botão **"Aprovar e Agendar"** fica disabled enquanto:

- Caption vazia, OU
- `media_url` ausente, OU
- Validação retorna erro

Mostra checklist visual em tempo real:

- ✅ Texto presente (X caracteres)
- ✅ Imagem 1080×1350 válida
- ⚠️ Proporção fora do padrão Instagram

### B4. Termômetro de Hype (leve)

Score local calculado client-side em `src/lib/quality-score.ts` (já existe): combina tamanho da legenda, presença de CTA, hashtags 5-15, emoji density. Sem chamada de IA = sem custo.

---

## Migrations / SQL

1. **Migration**: garantir `user_credentials` aceita label `make_backup` (já aceita — só convenção). Adicionar índice em `(user_id, provider, is_valid)`.
2. **Insert (não-migration)**: agendar cron `make-heartbeat-daily`.

## Arquivos

**Criados:**

- `src/components/agenda/InstagramMockupEditor.tsx` — mockup 60/40
- `src/components/agenda/MediaGeneratorPanel.tsx` — gerar/upload/regen
- `src/components/agenda/PreFlightChecklist.tsx` — validação visual
- `src/components/agenda/WebhookLockField.tsx` — campo com cadeado
- `src/routes/api/public/hooks/make-heartbeat.ts` — cron diário
- `supabase/functions/generate-post-image/index.ts` — Nano Banana

**Editados:**

- `src/routes/agenda.aprovacao.tsx` — usar novo editor
- `src/routes/api/public/hooks/publish-due-posts.ts` — ping + failover backup
- `src/components/agenda/MakeIntegrationForm.tsx` — persistir em `user_credentials` + cadeado + campo backup
- `src/components/agenda/PublisherHealthCard.tsx` — semáforo verde/amarelo/vermelho + última heartbeat
- `src/components/agenda/MakeHealthLED.tsx` — incluir estado heartbeat
- `src/lib/agenda-api.ts` — hooks `useWebhookCredentials`, `useGeneratePostImage`

## Decisões e ressalvas

- **Heartbeat 1×/dia (não a cada hora)**: economiza créditos do seu plano Make e evita ruído.
- **Failover automático só com confirmação dupla**: não troco para backup no 1º 410 — pode ser instabilidade momentânea do Make.
- **Imagem por Nano Banana (free)**: padrão `google/gemini-2.5-flash-image`. Se a qualidade não bater 90+ no termômetro, ofereço opção manual de subir para Nano Banana Pro (mais caro) — mas não automatizo isso.
- **Mockup IG**: vai parecer Instagram de verdade (avatar + handle + ícones + 1ª linha da legenda truncada com "... mais"), mas sem replicar pixel-perfect (evita parecer clone).
- **Migração de localStorage → user_credentials**: na 1ª carga, se houver URL no localStorage e nenhuma credencial salva, migra automaticamente e limpa o localStorage. Sem perda.

### 1. Diagnóstico Geral (Direto e Crítico)

O plano é ambicioso e resolve o problema da "mídia fantasma" (texto sem imagem). A transição do `localStorage` para o banco de dados é um movimento de **Arquitetura Sênior**. No entanto, a interface de aprovação 60/40 corre o risco de ficar poluída se não houver um rigor estético extremo. O sistema está se tornando um SaaS completo, e cada detalhe agora conta para a escalabilidade.

---

### 2. Problemas Encontrados (Técnico + UX/UI)

#### **UX/UI: O Mockup "Quase Lá"**

- **O Perigo do Mobile:** Uma stack vertical (imagem em cima, texto embaixo) em telas de celular pode esconder o botão "Aprovar". Se você tiver que rolar demais para aprovar, a fricção aumenta e o "piloto automático" parece um fardo.
- **Feedback de Erro na Geração:** O que acontece se a Nano Banana (IA de imagem) gerar algo bizarro? O plano atual foca no sucesso, mas o UX de elite exige um estado de **"Skeleton Loading"** (aqueles blocos cinzas pulsantes) enquanto a imagem nasce, para você não olhar para um espaço vazio.

#### **Técnico: O Nó do Webhook de Backup**

- **Failover Cego:** O plano propõe um backup automático. **Risco:** Se o seu primary deu erro 410 porque o cenário do Make foi deletado, é provável que o backup (se estiver na mesma conta) também tenha problemas. O sistema precisa de um alerta visual imediato: *"Danielly, o motor principal falhou. Estamos usando o reserva. Verifique suas conexões"*.

---

### 3. Riscos e Falhas Futuras (Antecipação)

- **Estouro de Memória/Storage:** Guardar imagens em base64 no banco de dados pode deixar a aplicação lenta. **Ajuste de Assessor:** Exijo que a Lovable salve apenas o link do **Bucket Supabase**, nunca o código da imagem direto na tabela.
- **A Falha do Heartbeat:** Um ping diário às 09:00 é bom, mas se o Make cair às 10:00, você só saberá no dia seguinte.
  - *Sugestão:* O ping deve acontecer **sempre que você abrir a aba Agenda**. É o "check-up ao ligar a chave".

---

### 4. Melhorias Recomendadas (Priorizadas)

1. **Cadeado Inteligente (UX):** O cadeado na URL é excelente. Adicione um efeito visual: quando trancado, o campo fica com opacidade de 70% em **Azul Marinho DSV**, reforçando que é um dado de infraestrutura protegida.
2.  **Checklist de Mídia (Conversão):** No Pre-Flight Check, não valide apenas o tamanho. Valide o **Contraste**. Se a IA gerar um texto branco em fundo amarelo (dourado claro), o sistema deve avisar: *"Baixa legibilidade detectada"*.
3. **Botão de "Mágica Visual":** No editor, adicione um botão de **"Aplicar Identidade DSV"**. Ele deve pegar qualquer imagem e aplicar automaticamente um filtro ou sobreposição leve com as suas cores oficiais.

---

### 5. Sugestões Específicas para Lovable

A Lovable deve elevar o nível do `InstagramMockupEditor`:

- **Incentivo Criativo:** "Lovable, utilize as bibliotecas de animação (Framer Motion) para que a transição entre 'Gerar Imagem' e a exibição do Mockup seja fluida, como se a imagem estivesse sendo 'revelada' em dourado."
- **IA de Texto-em-Imagem:** "Use o `gemini-2.5-flash-image` para interpretar o nicho de 'Reabilitação de Crédito' e criar metáforas visuais (correntes se quebrando, sol nascendo sobre gráficos) em vez de apenas fotos genéricas de escritórios.".

---

### 6. Próximos Passos Claros

1. **Executar Migração de Dados:** Mover suas URLs do Make para o cofre seguro do banco de dados (User Credentials).
2. **Ativar o Editor Visual:** Iniciar a construção do Mockup 60/40.
3. **Primeiro Teste de Geração:** Gerar a imagem do post "Mito da Dívida Paga" usando a nova função de IA gratuita.1. Diagnóstico Geral (Direto e Crítico)
  O plano é ambicioso e resolve o problema da "mídia fantasma" (texto sem imagem). A transição do `localStorage` para o banco de dados é um movimento de **Arquitetura Sênior**. No entanto, a interface de aprovação 60/40 corre o risco de ficar poluída se não houver um rigor estético extremo. O sistema está se tornando um SaaS completo, e cada detalhe agora conta para a escalabilidade.
  ---
  ### 2. Problemas Encontrados (Técnico + UX/UI)
  #### **UX/UI: O Mockup "Quase Lá"**
  - **O Perigo do Mobile:** Uma stack vertical (imagem em cima, texto embaixo) em telas de celular pode esconder o botão "Aprovar". Se você tiver que rolar demais para aprovar, a fricção aumenta e o "piloto automático" parece um fardo.
  - **Feedback de Erro na Geração:** O que acontece se a Nano Banana (IA de imagem) gerar algo bizarro? O plano atual foca no sucesso, mas o UX de elite exige um estado de **"Skeleton Loading"** (aqueles blocos cinzas pulsantes) enquanto a imagem nasce, para você não olhar para um espaço vazio.
  #### **Técnico: O Nó do Webhook de Backup**
  - **Failover Cego:** O plano propõe um backup automático. **Risco:** Se o seu primary deu erro 410 porque o cenário do Make foi deletado, é provável que o backup (se estiver na mesma conta) também tenha problemas. O sistema precisa de um alerta visual imediato: *"Danielly, o motor principal falhou. Estamos usando o reserva. Verifique suas conexões"*.
  ---
  ### 3. Riscos e Falhas Futuras (Antecipação)
  - **Estouro de Memória/Storage:** Guardar imagens em base64 no banco de dados pode deixar a aplicação lenta. **Ajuste de Assessor:** Exijo que a Lovable salve apenas o link do **Bucket Supabase**, nunca o código da imagem direto na tabela.
  - **A Falha do Heartbeat:** Um ping diário às 09:00 é bom, mas se o Make cair às 10:00, você só saberá no dia seguinte.
    - *Sugestão:* O ping deve acontecer **sempre que você abrir a aba Agenda**. É o "check-up ao ligar a chave".
  ---
  ### 4. Melhorias Recomendadas (Priorizadas)
  1. **Cadeado Inteligente (UX):** O cadeado na URL é excelente. Adicione um efeito visual: quando trancado, o campo fica com opacidade de 70% em **Azul Marinho DSV**, reforçando que é um dado de infraestrutura protegida.
  2.  **Checklist de Mídia (Conversão):** No Pre-Flight Check, não valide apenas o tamanho. Valide o **Contraste**. Se a IA gerar um texto branco em fundo amarelo (dourado claro), o sistema deve avisar: *"Baixa legibilidade detectada"*.
  3. **Botão de "Mágica Visual":** No editor, adicione um botão de **"Aplicar Identidade DSV"**. Ele deve pegar qualquer imagem e aplicar automaticamente um filtro ou sobreposição leve com as suas cores oficiais.
  ---
  ### 5. Sugestões Específicas para Lovable
  A Lovable deve elevar o nível do `InstagramMockupEditor`:
  - **Incentivo Criativo:** "Lovable, utilize as bibliotecas de animação (Framer Motion) para que a transição entre 'Gerar Imagem' e a exibição do Mockup seja fluida, como se a imagem estivesse sendo 'revelada' em dourado."
  - **IA de Texto-em-Imagem:** "Use o `gemini-2.5-flash-image` para interpretar o nicho de 'Reabilitação de Crédito' e criar metáforas visuais (correntes se quebrando, sol nascendo sobre gráficos) em vez de apenas fotos genéricas de escritórios.".
  ---
  ### 6. Próximos Passos Claros
  1. **Executar Migração de Dados:** Mover suas URLs do Make para o cofre seguro do banco de dados (User Credentials).
  2. **Ativar o Editor Visual:** Iniciar a construção do Mockup 60/40.
  3. **Primeiro Teste de Geração:** Gerar a imagem do post "Mito da Dívida Paga" usando a nova função de IA gratuita.