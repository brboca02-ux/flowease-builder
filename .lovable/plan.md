# AutoFlow Agenda v3 — Nível SaaS Premium

Refinamentos finais sobre o v2. Foco: **veracidade absoluta de status**, **validação de mídia compatível com Instagram**, **inteligência real de conteúdo**, **produção em massa** e **observabilidade**.

> **Nota:** rate limiting fica de fora — o backend ainda não tem primitivos próprios para isso.

## 1. Status com confirmação assíncrona + timeout

Nova máquina de estados:

```text
draft → scheduled → publishing → sent_to_buffer → awaiting_confirmation → posted
                         │             │                    │
                         └─► error     └─► (timeout 30min) ─┴─► unknown
```

Schema delta em `instagram_posts`:

- `awaiting_since timestamptz` (marca quando virou `awaiting_confirmation`)
- `status` enum ganha `awaiting_confirmation` e `unknown`

Cron `check-buffer-status` (5min):

- Promove `sent_to_buffer → awaiting_confirmation` após 1ª verificação sem `service_update_id`.
- Se `awaiting_since < now() - 30min` → status `unknown` + evento + alerta no dashboard ("Resolver" abre modal de reconciliação manual).

## 2. Reconciliação diária

Novo cron `reconcile-buffer-daily` (1x/dia, 03:00 UTC):

- Busca todos os posts em `sent_to_buffer | awaiting_confirmation | unknown` dos últimos 7 dias.
- Para cada, consulta `GET /updates/{buffer_post_id}` no Buffer.
- Atualiza estado real (`posted` se confirmado, `error` se Buffer descartou, `unknown` se sumiu).
- Grava evento `reconciled` com diff antes/depois.

Sem isso, drift entre nosso DB e o Buffer cresce silenciosamente.

## 3. Validação de mídia profissional (não só HEAD)

`MediaUploader` faz validação client + edge, antes do upload final:


| Check                 | Regra                                                             |
| --------------------- | ----------------------------------------------------------------- |
| MIME real             | `file.type ∈ {image/jpeg, image/png, video/mp4, video/quicktime}` |
| Tamanho               | Imagem ≤ 8MB, vídeo ≤ 100MB                                       |
| Resolução mínima      | Imagem ≥ 320×320, vídeo ≥ 600×600                                 |
| Aspect ratio por tipo | Feed: 1:1, 4:5, 1.91:1 · Reels/Stories: 9:16 (tolerância ±2%)     |
| Duração vídeo         | Reels 3–90s, Stories 1–60s, Feed 3–60s                            |


Detecção:

- Imagem: `<img>` em memória → `naturalWidth/Height`.
- Vídeo: `<video preload="metadata">` → `videoWidth/Height/duration`.
- MIME: `file.type` + magic bytes (primeiros 12 bytes via `slice().arrayBuffer()`) para evitar spoofing de extensão.

Erros mostram **exatamente** qual regra falhou e qual a regra esperada. Edge function `publish-to-buffer` revalida (defesa em profundidade).

## 4. Score híbrido (heurística + IA)

`QualityScoreV3` combina:

**Heurísticas determinísticas (60 pts)** — calculadas client-side, sem IA:

- Hook nas primeiras 125 chars: presença de número, pergunta ou afirmação curta (15)
- Pergunta no corpo (sinal de engajamento): 10
- CTA detectado por regex (comente/salve/marque/clique/link na bio): 10
- Diversidade de hashtags: 3 nicho + 5 médio + 5 amplo = 15
- Estrutura: ≥ 2 quebras de linha, ≤ 4 linhas seguidas sem espaço: 10

**Avaliação IA (40 pts)** — relevância + alinhamento ao nicho.

Total /100. Heurísticas evitam que IA "engane IA" — IA não consegue inflar nota nas dimensões objetivas.

## 5. Timezone visível sempre

Em todo lugar que mostra horário:

```text
18:00  (Seg, 21 abr)
GMT-3 · Horário de Brasília
```

Helper `formatScheduledLocal(date, tz)` em `src/lib/timezone.ts` retorna `{ time, date, tzLabel, offset }`. Usado em cards, dashboard, editor, e-mails de erro.

## 6. IA com memória semanal

`generate-post-ai` e `generate-week-strategy` recebem contexto:

- Últimos 10 posts publicados do usuário (caption + tipo + hashtags).
- Posts agendados na mesma semana.

Prompt instrui: "Mantenha continuidade narrativa. Não repita o mesmo gancho/hashtags dos últimos 10. Crie variação temática."

Tabela `user_content_profile` (1:1 com user):

- `niche text`, `voice_tone text`, `target_audience text`, `signature_phrases text[]`, `forbidden_topics text[]`
- Configurada em `/agenda/settings`. Injetada em todo prompt de geração.

## 7. Hashtag performance tracking

Tabela `hashtag_performance`:

```text
id, user_id, hashtag, used_count, last_used_at, avg_post_score, last_post_status
```

- Cada vez que um post é agendado, incrementa `used_count` e atualiza `last_used_at`.
- Quando post vira `posted`, atualiza `avg_post_score` com o score final (média móvel).
- `HashtagsInput` mostra ranking ao sugerir: ⭐ usadas com bom score, ⏸️ não usadas há 14+ dias (boas para rotação), ⛔ usadas nos últimos 3 dias (cooldown).

## 8. Dashboard "Hoje" → Centro de Comando

Adições à `/agenda/hoje`:

- **Próximo post**: countdown ao vivo "Publica em 02:14:33" com thumb.
- **Alertas proativos** (banner topo, dismissable):
  - "Token Buffer expira em 5 dias — Reconectar"
  - "3 posts sem mídia para amanhã — Resolver"
  - "Horário 12:00 vazio nos próximos 2 dias"
- **Cards de erro** com botão **"Resolver"** que abre wizard:
  1. Mostra `error_message` em linguagem simples
  2. Sugere ação (re-upload mídia / regenerar legenda / tentar novamente)
  3. Executa correção sem sair do dashboard
- **Métricas** (últimos 30 dias): taxa de sucesso de publicação (% `posted` / total `scheduled`), tempo médio `scheduled → posted`, top 5 erros agrupados.

## 9. Produção em massa

### Modo Lote

Botão `📋 Modo Lote` no calendário ativa seleção múltipla:

- Click em slots seleciona/desseleciona.
- Toolbar fixa aparece: `[Editar em massa] [Duplicar] [Excluir] [Mudar status]`.
- Editor em lote: campos viram "manter individual" ou "aplicar a todos" (checkbox por campo).

### Duplicar

Botão `[Duplicar]` em todo PostCard e dentro do editor:

- Copia tudo exceto `id`, `scheduled_at`, `status` (vira `draft`), `buffer_post_id`.
- Abre seletor de slot vazio para colar.

### Templates reutilizáveis

Tabela `post_templates`:

```text
id, user_id, name, caption_template, hashtags, post_type, created_at
```

- Botão `💾 Salvar como template` no editor.
- Aba `📚 Templates` no editor: lista + botão "Usar" preenche editor atual.
- Suporta variáveis `{tema}`, `{data}` substituídas no momento do uso.

## 10. Anti-erro invisível: Pre-flight simulation

Antes de mudar status para `scheduled`, edge function `preflight-check`:

- Revalida mídia (HEAD + MIME)
- Valida caption (tamanho, hashtags ≤ 30)
- Verifica conexão Buffer ativa (cache 60s)
- Detecta conflito de horário (já existe post no mesmo `scheduled_at`)
- Detecta hashtags em cooldown

Falha → não agenda, mostra modal "Não foi possível agendar" com checklist do que corrigir. Usuário nunca descobre erro só na hora de publicar.

## 11. Observabilidade

Tabela `system_metrics` (agregada por hora via cron):

```text
hour, total_attempts, total_success, total_error, total_unknown,
avg_latency_ms, top_error_codes jsonb
```

Rota `/agenda/health` (admin do próprio usuário, não global):

- Gráfico de taxa de sucesso (últimos 7 dias)
- Tempo médio de publicação
- Lista de erros por código
- Status atual: Buffer connected? Última publicação OK?

## 12. Modo Automático (opt-in)

Toggle em `/agenda/settings`: **"🤖 Piloto automático semanal"**

- Toda Domingo 20:00, edge function `auto-pilot-weekly` roda:
  1. Verifica se semana seguinte tem < 21 posts agendados
  2. Chama `generate-week-strategy` para preencher slots vazios
  3. Cria como `draft` (não `scheduled` direto — segurança)
  4. Envia notificação in-app: "21 posts criados como rascunho. Revise antes de agendar."
- Usuário tem controle final, mas elimina trabalho repetitivo.

## Arquivos novos/alterados (delta sobre v2)

```text
NOVOS:
+ supabase/migrations/<ts>_agenda_v3.sql
    - status enum + awaiting_confirmation + unknown
    - awaiting_since, hashtag_performance, user_content_profile,
      post_templates, system_metrics
+ supabase/functions/reconcile-buffer-daily/index.ts
+ supabase/functions/preflight-check/index.ts
+ supabase/functions/auto-pilot-weekly/index.ts
+ supabase/functions/aggregate-metrics/index.ts        (cron horário)
+ src/lib/media-validation.ts                          (MIME magic bytes + dims)
+ src/lib/timezone.ts                                  (formatScheduledLocal)
+ src/components/agenda/QualityScoreV3.tsx             (heurística + IA)
+ src/components/agenda/BatchModeToolbar.tsx
+ src/components/agenda/BatchEditPanel.tsx
+ src/components/agenda/DuplicateButton.tsx
+ src/components/agenda/TemplatesTab.tsx
+ src/components/agenda/SaveAsTemplateButton.tsx
+ src/components/agenda/NextPostCountdown.tsx
+ src/components/agenda/ProactiveAlerts.tsx
+ src/components/agenda/ResolveErrorWizard.tsx
+ src/components/agenda/HashtagPerformanceBadge.tsx
+ src/routes/agenda.health.tsx
+ src/routes/agenda.templates.tsx                      (gerenciador de templates)

ALTERADOS:
~ supabase/functions/publish-to-buffer/index.ts        (revalida mídia + status novo)
~ supabase/functions/check-buffer-status/index.ts      (timeout 30min → unknown)
~ supabase/functions/generate-post-ai/index.ts         (memória últimos 10 posts +
                                                        user_content_profile)
~ supabase/functions/generate-week-strategy/index.ts   (continuidade narrativa)
~ src/components/agenda/MediaUploader.tsx              (validação completa pré-upload)
~ src/components/agenda/HashtagsInput.tsx              (badges de performance)
~ src/components/agenda/PostStatusBadge.tsx            (7 estados visuais)
~ src/components/agenda/PostTimeline.tsx               (5 pontos: scheduled →
                                                        publishing → sent → awaiting → posted)
~ src/components/agenda/PostCard.tsx                   (botão duplicar +
                                                        seleção em modo lote)
~ src/components/agenda/PostEditorPanel.tsx            (templates + duplicar +
                                                        score v3 + horário local)
~ src/routes/agenda.hoje.tsx                           (countdown + alertas +
                                                        métricas + resolver)
~ src/routes/agenda.settings.tsx                       (content_profile + auto-pilot)
~ src/lib/agenda-api.ts                                (templates, performance, métricas)
```

## Setup necessário (delta)

1. **Webhook Buffer**: configurar URL `https://<projeto>.lovable.app/api/buffer-webhook` no painel do Buffer + secret `BUFFER_WEBHOOK_SECRET`.
2. **Content Profile**: usuário preenche nicho/tom/audiência uma vez para a IA ter contexto.
3. Demais setup do v2 mantido (login, connector Buffer, migração).

## Resposta direta aos pontos do feedback


| Crítica                           | Endereçado por                                    |
| --------------------------------- | ------------------------------------------------- |
| `awaiting_confirmation` + timeout | §1 (estado novo + 30min → unknown)                |
| Webhook não 100% confiável        | §2 (reconciliação diária)                         |
| Score IA enganando IA             | §4 (60 pts heurística determinística)             |
| Validação mídia incompleta        | §3 (MIME real + dims + aspect ratio + duração)    |
| Timezone confuso                  | §5 ("18:00 GMT-3" sempre visível)                 |
| IA sem memória                    | §6 (últimos 10 posts no prompt + content_profile) |
| Clusters simples demais           | §7 (performance tracking real)                    |
| Dashboard fraco                   | §8 (countdown + alertas + resolver + métricas)    |
| Falta produção em massa           | §9 (modo lote + duplicar + templates)             |
| Anti-erro invisível               | §10 (preflight-check)                             |
| Sem monitoramento                 | §11 (`system_metrics` + `/agenda/health`)         |
| Modo automático                   | §12 (auto-pilot opt-in)                           |


# 💡 SE QUISER FAZER DIREITO MESMO

Você pode criar:

### botão:

```
[ Importar conteúdo externo ]
```

Aceita:

-   
Pomelli  

-   
ChatGPT  

-   
qualquer texto  

- &nbsp;
  &nbsp;
  ## 👉 1. PERFIL ESTRATÉGICO (OBRIGATÓRIO)
  Você já começou com `user_content_profile`, mas precisa ficar **mais profundo**.
  ### Estrutura ideal:
  ```
  Nicho:
  Ex: Limpeza de nome / crédito

  Público:
  Ex: Pessoas negativadas, 25–45 anos, desesperadas por crédito

  Dor principal:
  Ex: Nome sujo, score baixo, vergonha, bloqueio financeiro

  Desejo:
  Ex: Ter crédito aprovado, voltar a comprar, sensação de liberdade

  Produto:
  Ex: Diagnóstico de crédito + plano de ação

  Tom:
  Ex: Direto, simples, autoridade + empatia

  Promessa:
  Ex: Aumentar score e facilitar aprovação
  ```
  👉 Isso NÃO pode ser opcional  
    
  👉 Isso é o que guia TODA a IA
  ---
  # 🧠 2. A IA NÃO DEVE “CRIAR LIVREMENTE”
  Ela deve seguir regras.
  ## ❌ Errado:
  “crie um post sobre vendas”
  ## ✅ Certo:
  “crie um post para pessoas com nome sujo que querem crédito aprovado, levando para diagnóstico”
  ---
  # 🎯 3. ESTRUTURA DE POST QUE VENDE
  Todo post precisa seguir isso:
  ```
  1. GANCHO (parar o scroll)
  2. DOR (mostrar que entende)
  3. QUEBRA DE CRENÇA
  4. MICRO SOLUÇÃO
  5. CTA (ação clara)
  ```
  ---
  ## 💥 Exemplo real (do seu nicho)
  ```
  Se você tem o nome sujo, isso pode estar te impedindo de conseguir crédito — mas não é só isso.

  Muita gente acha que só limpar o nome resolve… e não resolve.

  O score continua baixo, e o banco continua recusando.

  Existe uma forma de organizar seu perfil financeiro e aumentar suas chances de aprovação.

  Se quiser saber como está seu caso, comenta “ANÁLISE” que eu te explico.
  ```
  👉 Isso vende  
    
  👉 Isso não é genérico
  ---
  # 🧠 4. TIPOS DE CONTEÚDO (FUNIL)
  Você não pode postar aleatório.
  ## Distribuição ideal (por semana):
  -   
  40% dor / identificação  

  -   
  30% autoridade  

  -   
  20% prova  

  -   
  10% oferta  

  ---
  ## Exemplo:
  -   
  “Por que seu score não sobe” (dor)  

  -   
  “3 erros que bancos analisam” (autoridade)  

  -   
  “Cliente aprovado mesmo negativado” (prova)  

  -   
  “Quer análise do seu caso?” (oferta)  

  ---
  # 🤖 5. COMO SUA IA DEVE FUNCIONAR (NA PRÁTICA)
  Antes de gerar, ela precisa receber:
  ```
  - nicho
  - público
  - dor
  - objetivo (venda, engajamento, autoridade)
  - tipo de post
  ```
  ---
  ## 💡 Prompt ideal interno:
  ```
  Você é especialista em marketing para Instagram focado em conversão.

  Crie um post para:
  - Nicho: [X]
  - Público: [X]
  - Dor: [X]
  - Objetivo: gerar leads
  - Tipo: dor + CTA

  Use linguagem simples, direta e emocional.
  Inclua CTA claro para comentário ou mensagem.
  ```
  ---
  # 🔥 6. SISTEMA QUE VOCÊ PRECISA IMPLEMENTAR
  ## 👉 Antes do botão “Gerar IA”
  Adicionar seleção:
  ```
  Objetivo do post:
  ( ) Engajamento
  ( ) Autoridade
  ( ) Prova
  ( ) Venda
  ```
  ---
  ## 👉 E também:
  ```
  Tema do post:
  [ campo texto ]
  ```
  ---
  👉 Isso muda tudo
  ---
  # ⚠️ ERROS QUE VOCÊ PRECISA EVITAR
  ## ❌ Deixar IA gerar sem contexto
  ## ❌ Não definir público
  ## ❌ Não ter CTA
  ## ❌ Postar só conteúdo “bonito”
  ## ❌ Não ter sequência
  ---
  # 🧠 VERDADE DURA
  👉 Instagram que vende não é:
  “postar todo dia”
  👉 é:
  **postar com estratégia + repetição + mensagem certa**
  ---
  # 🎯 RESUMO
  Para sua IA gerar conteúdo que VENDE:
  ## ✅ você precisa:
  - perfil estratégico claro  

  - estrutura de post  
  controle de objetivo
  - distribuição de conteúdo
  - CTA sempre
      
    Fora de escopo (próxima onda)

- Repost inteligente baseado em performance histórica
- Análise de sentimento dos comentários (precisa Meta Insights)
- A/B testing de captions
- Geração de imagem por IA integrada ao editor
- Notificações push/email (apenas in-app por enquanto)  


Você é um especialista em marketing digital e copywriting focado em Instagram com objetivo de gerar LEADS e VENDAS.

Crie um post altamente persuasivo baseado nas informações abaixo.

## CONTEXTO DO NEGÓCIO

Nicho: Limpeza de nome e aumento de score de crédito

Público-alvo: Pessoas negativadas, com score baixo, que não conseguem crédito e estão frustradas financeiramente

Idade média: 25 a 45 anos

Dor principal: Nome sujo, dificuldade de aprovação, vergonha e bloqueio financeiro

Desejo: Ter crédito aprovado, aumentar score, voltar a comprar e ter liberdade financeira

Produto/Serviço: Diagnóstico de crédito + plano de ação para aumento de score

## OBJETIVO DO POST

{OBJETIVO_DO_POST}

(opções: engajamento, autoridade, prova, venda)

## TEMA DO POST

{TEMA_DO_POST}

## TIPO DE POST

{TIPO_DE_POST}

(opções: dor, educativo, prova, quebra de crença, oferta)

## INSTRUÇÕES DE COPY (OBRIGATÓRIO)

O post deve seguir exatamente essa estrutura:

1. GANCHO forte na primeira linha (algo que pare o scroll)

2. Identificação com a dor da pessoa

3. Quebra de crença (mostrar que o que ela acredita pode estar errado)

4. Mini solução ou insight

5. CTA claro (comentar, chamar no direct ou clicar no link da bio)

## REGRAS IMPORTANTES

- Linguagem simples, direta e emocional (nível Brasil real, nada formal)

- Fale como se estivesse conversando com UMA pessoa

- Use frases curtas

- Pode usar emojis com moderação

- NÃO seja genérico

- NÃO use frases clichês tipo "acredite em você"

- Foque em conversão, não em parecer bonito

## CTA (OBRIGATÓRIO)

Sempre incluir chamada para ação clara, como:

- "comenta ANALISE"

- "me chama no direct"

- "clica no link da bio"

## HASHTAGS

Gere entre 10 e 15 hashtags relevantes misturando:

- nicho (#nomesujo, #scorebaixo)

- médio alcance

- amplo (#finanças, #dinheiro)

## FORMATO DE SAÍDA

Retorne exatamente assim:

CAPTION: [texto do post]

HASHTAGS:  [lista de hashtags]

IDEIA DE IMAGEM: [descreva uma imagem que combine com o post]

# 🧠 COMO USAR (IMPORTANTE)

Toda vez que for gerar, você só troca isso:

```
OBJETIVO_DO_POST: venda
TEMA_DO_POST: pessoas que não conseguem cartão de crédito mesmo com nome limpo
TIPO_DE_POST: quebra de crença
```

---

# 🔥 EXEMPLO REAL (GERADO COM ESSE PROMPT)

## Entrada:

```
OBJETIVO: venda
TEMA: score baixo mesmo com nome limpo
TIPO: quebra de crença
```

## Saída esperada:

```
CAPTION:
Se o seu nome está limpo e mesmo assim você não consegue crédito… o problema não é o banco.

E provavelmente ninguém nunca te explicou isso.

Muita gente acha que só tirar o nome do Serasa resolve — mas o score continua baixo e o sistema continua te bloqueando.

Os bancos analisam muito mais coisa do que só “nome limpo”.

Se o seu perfil não estiver organizado, você continua sendo visto como risco.

A boa notícia é que isso tem solução — e não é complicado.

Com um diagnóstico certo, dá pra entender exatamente o que está travando seu crédito.

Se quiser que eu analise seu caso, comenta “ANÁLISE” aqui embaixo 👇

HASHTAGS:
#nomesujo #scorebaixo #creditoaprovado #limpardenome #serasa #financas #dinheiro #educacaofinanceira #score #credito

IDEIA DE IMAGEM:
Pessoa olhando o celular com expressão de frustração após tentativa de crédito negado, com texto na imagem: "Nome limpo, mas sem crédito?"
```

---

# 💡 MELHORIA AVANÇADA (RECOMENDADO)

Dentro do seu sistema, transforme isso em campos:

-   
objetivo (select)  

-   
tipo (select)  

-   
tema (input)  


👉 Isso faz sua IA parecer MUITO mais inteligente

---

# 🧨 ERRO QUE VOCÊ NÃO PODE COMETER

NUNCA deixar assim:

```
"gere um post sobre crédito"
```

👉 Isso destrói conversão

---

# 🎯 RESULTADO DISSO

Com esse prompt:

- seus posts ficam consistentes
- sua comunicação fica alinhada
- você começa a gerar leads
- seu Instagram vira canal de venda

# 🚀 AGORA: SUA SEQUÊNCIA PRONTA PRA VENDER

Vou te entregar **1 semana completa (3 posts por dia = 21 posts)**  
Já pensada para:

👉 gerar leads  
👉 criar autoridade  
👉 preparar venda  
👉 converter

---

# 📅 ESTRUTURA DA SEMANA

- Manhã → **Dor / identificação**
- Tarde → **Autoridade / educação**
- Noite → **Conversão / CTA**

---

# 🧨 SEGUNDA-FEIRA (QUEBRA + CONSCIÊNCIA)

### 08:00 — DOR

Tema: Nome sujo travando a vida

```
Se você tem o nome sujo, sua vida financeira está travada — mesmo que você não perceba.

Você não consegue crédito, parcelamento, limite… e começa a achar que o problema é você.

Mas não é.

O sistema te bloqueia automaticamente.

E enquanto você não resolver isso da forma certa, nada muda.

Comenta “LIMPAR” que eu te explico por onde começar 👇
```

---

### 12:00 — AUTORIDADE

Tema: Erros comuns

```
3 erros que fazem seu score NÃO subir:

1. Achar que só pagar dívida resolve  
2. Não movimentar o CPF  
3. Ignorar seu histórico financeiro  

Score não sobe sozinho.

Ele precisa ser construído.

Se você está fazendo errado, vai continuar travado.

Salva esse post pra não esquecer.
```

---

### 18:00 — CONVERSÃO

```
Se você já tentou limpar seu nome e mesmo assim não conseguiu crédito…

Você não está sozinho.

A maioria das pessoas resolve “metade do problema”.

E por isso continua sendo negada.

Eu faço um diagnóstico completo do seu perfil e mostro exatamente o que está travando.

Se quiser, comenta “ANÁLISE” 👇
```

---

# 🧨 TERÇA-FEIRA (QUEBRA DE CRENÇA)

### 08:00 — DOR

```
Nome limpo NÃO significa crédito aprovado.

E isso frustra muita gente.

Porque ninguém explica o que vem depois.

O score continua baixo  
Os bancos continuam negando  

E você não entende o porquê.

Se isso já aconteceu com você, comenta “EU” 👇
```

---

### 12:00 — EDUCATIVO

```
O banco analisa isso antes de te dar crédito:

- seu score  
- seu histórico  
- sua movimentação  

Não é só “nome limpo”.

Se seu perfil não for confiável, você continua sendo recusado.

Entender isso muda tudo.
```

---

### 18:00 — CONVERSÃO

```
Você pode estar a 1 ajuste de conseguir crédito…

Mas sem saber o que ajustar, você continua travado.

Eu analiso seu perfil e te mostro exatamente o que fazer.

Comenta “QUERO” que eu te explico 👇
```

---

# 🧨 QUARTA-FEIRA (PROVA + AUTORIDADE)

### 08:00 — PROVA

```
Essa pessoa estava com score baixo e nome negativado…

Depois de organizar o perfil, conseguiu aprovação.

Não foi sorte.

Foi estratégia.

Se você está na mesma situação, dá pra resolver também.
```

---

### 12:00 — EDUCATIVO

```
Score não sobe com tempo.

Score sobe com ação certa.

Se você não fizer nada, ele continua igual.

Ou pior.

Pare de esperar e comece a agir.
```

---

### 18:00 — CONVERSÃO

```
A maioria das pessoas tenta resolver sozinha…

E perde tempo.

Com um diagnóstico certo, você resolve mais rápido.

Se quiser que eu veja seu caso, comenta “ANÁLISE” 👇
```

---

# 🧨 QUINTA-FEIRA (EMOÇÃO + IDENTIFICAÇÃO)

### 08:00 — DOR

```
Ter o nome sujo não é só financeiro…

É emocional.

Vergonha  
Bloqueio  
Ansiedade  

Mas isso tem solução.

E começa com o passo certo.
```

---

### 12:00 — AUTORIDADE

```
Não existe milagre para aumentar score.

Existe método.

E quem não segue método, não sai do lugar.

Simples assim.
```

---

### 18:00 — CONVERSÃO

```
Se você quer voltar a ter crédito…

Você precisa entender o que está travando hoje.

Eu posso te mostrar.

Comenta “COMEÇAR” 👇
```

---

# 🧨 SEXTA-FEIRA (URGÊNCIA)

### 08:00

```
Quanto mais tempo você fica com o nome sujo…

Mais difícil fica sair.

Tempo piora sua situação.

Não ignore isso.
```

---

### 12:00

```
Se você não organiza seu CPF…

Os bancos continuam te vendo como risco.

E não aprovam.

Mesmo que você “mereça”.
```

---

### 18:00 — CONVERSÃO FORTE

```
Se você quer resolver isso de vez…

Eu posso te ajudar.

Mas precisa dar o primeiro passo.

Comenta “AGORA” 👇
```

---

# 🧨 SÁBADO (LEVE + ENGAJAMENTO)

### 08:00

```
Você já teve crédito negado?

Sim ou não?
```

---

### 12:00

```
Qual sua maior dificuldade hoje?

Score baixo ou nome sujo?
```

---

### 18:00

```
Se você pudesse resolver isso hoje…

Você resolveria?

Se sim, comenta “SIM” 👇
```

---

# 🧨 DOMINGO (REFLEXÃO + PREPARO)

### 08:00

```
Semana nova, mesma situação?

Ou você vai mudar isso?
```

---

### 12:00

```
Ignorar seu crédito hoje…

vai te travar amanhã.
```

---

### 18:00 — FECHAMENTO

```
Se você quer começar a semana resolvendo sua vida financeira…

Eu posso te ajudar.

Comenta “COMEÇAR” 👇
```

---

# 🚀 COMO USAR NA LOVABLE

## 👉 Fluxo:

1.   
Criar semana (21 slots)  

2.   
Colar esses conteúdos  

3.   
Ajustar com IA se quiser  

4.   
Salvar como `draft`  

5. Revisar rápido
6. Agendar