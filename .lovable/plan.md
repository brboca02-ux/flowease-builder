

# AutoFlow v4 — Execução Real Mínima + Engine de Verdade

Plano focado: **execução real** RSS → OpenAI → Webhook (sem OAuth, sem mentira), engine com fila e retry, e os refinamentos críticos que você apontou. Mantém tudo do v4 anterior, mas troca "Produção (em breve)" por **"Produção (beta)"** funcional.

> **Premissa honesta:** só liberamos execução real para os 3 nós que conseguimos rodar 100% no Worker SSR sem OAuth: **RSS** (fetch público), **OpenAI** (via Lovable AI Gateway, já configurado), **Webhook** (POST HTTP). Buffer/Sheets/Instagram continuam só em simulação até termos OAuth e fila dedicada.

## 1. Execução real — Fase 1 (RSS → OpenAI → Webhook)

### Engine

Server function `executeWorkflow({ workflowId, mode })`:

```text
1. lock por workflow (advisory lock no Postgres)
2. carregar nodes/edges + topological sort
3. preflightCheck() — bloqueia se inválido
4. para cada node em ordem:
     a. validar credencial (chamada real de teste se nunca validada)
     b. executar handler do tipo
     c. salvar execution_steps (input, output, duração, erro)
     d. se erro: aplicar política do node (parar | continuar | retry)
5. encerrar execution + métricas
6. liberar lock
```

### Handlers reais (apenas estes na Fase 1)

| Tipo | Implementação |
|---|---|
| `rss` | `fetch(url)` + parse XML com `fast-xml-parser` (Worker-safe). Saída: `{items: [{title, link, content, pubDate}]}`. **Status especial `EMPTY_RESULT`** se zero itens. |
| `openai` | Chamada via Lovable AI Gateway (`google/gemini-2.5-flash` por padrão, free). Recebe `{prompt, input}`, devolve `{text, tokens, costEstimate}`. |
| `webhook` | `fetch(url, {method, headers, body})`. Timeout 10s. Retry 3x com backoff exponencial (1s, 2s, 4s). |

Demais nós (Buffer, Instagram, Sheets, etc.) levantam `UNSUPPORTED_IN_PRODUCTION` com mensagem clara: *"Este nó só roda em simulação. Em breve."*

### Toggle no header

```text
[ 🧪 Simulação  |  🚀 Produção (beta) ]
```

Banner permanente em modo Produção: *"Beta — só RSS, OpenAI e Webhook executam de verdade. Outros nós continuam simulados."*

## 2. Tabela `execution_steps` (engine real)

Adicionar à migração:

```text
execution_steps
  id, execution_id (fk workflow_executions), node_id,
  step_order, status ('pending'|'running'|'success'|'error'|'skipped'),
  input_payload jsonb, output_payload jsonb,
  error_code, error_message,
  attempt int default 1, started_at, finished_at, duration_ms
```

Cada nó executado vira uma linha. Histórico mostra timeline real, não animação.

### Lock por workflow (anti-race real)

```sql
SELECT pg_try_advisory_lock(hashtext(workflow_id::text));
```

Se já está rodando: server function devolve `{busy: true, currentExecutionId}` e UI mostra *"Já está executando — ver progresso"*.

## 3. Persistência otimizada (resolve o jsonb gigante)

**Problema apontado:** `workflow_versions.snapshot` cresce muito.

**Solução:**
- Manter só **5 versões** (trigger de cleanup, já previsto).
- Comprimir snapshot com **gzip** antes de gravar (`bytea` em vez de `jsonb`). Tamanho típico: 80% menor.
- Coluna `snapshot_hash` (sha256) para deduplicar — se hash igual à versão anterior, não cria nova.
- Retenção de `execution_steps`: trigger apaga steps de execuções > 30 dias.

## 4. Stores com selectors (anti re-render)

Todos os componentes passam a usar selectors granulares:

```ts
// errado (re-renderiza a cada mudança):
const store = useWorkflowStore()

// certo:
const nodes = useWorkflowStore(s => s.nodes)
const isSimulating = useExecutionStore(s => s.isRunning)
```

Adicionar `shallow` do zustand onde lê múltiplos campos. Documentar em comentário no topo de cada store.

## 5. Auto-resolver com bloqueio honesto

Mantém os 2 botões (`🧪 Corrigir para teste` / `🔒 Resolver definitivamente`), mas:

- Workflow com **qualquer nó em modo `demo`** → toggle Produção fica **desabilitado** com tooltip:
  > ⚠️ Você está usando dados de teste em N nós. Execução real bloqueada até configurar credenciais reais.
- Botão "Configurar todos" leva direto à página de credenciais.

## 6. Validações honestas (sem fake)

`validateRateLimitWindow` vira **estimativa explícita**:

```text
⚠️ Estimativa baseada em uso típico — pode variar.
   OpenAI free tier: ~60 req/min. Seu workflow faz ~12/run.
```

Nunca apresenta como fato. Texto sempre começa com "Estimativa:".

## 7. Credenciais — segurança real

- `pgsodium` com **chave gerenciada pelo Supabase** (não hardcoded).
- Função `decrypt_credential(id)` é `SECURITY DEFINER`, só callable por server functions com `service_role`.
- Frontend **nunca** vê o secret — só `is_valid`, `label`, `last_validated_at`.
- Server function `testCredential(id)` faz chamada mínima real:
  - OpenAI: `models.list` via Lovable Gateway
  - Webhook: `OPTIONS` no endpoint
  - Buffer: `GET /user.json` (quando ativarmos)
- Resultado atualiza `is_valid` + `last_validated_at`.

## 8. IA Co-Pilot — confiança + dúvida explícita

Painel de interpretação ganha seção:

```text
Confiança: 78%

Por que posso estar errado:
• "postar" pode significar Instagram OU Buffer
• Não detectei agendamento — assumi execução manual
• "diariamente" → criei trigger schedule, mas você pode querer cron específico

[Revisar prompt] [Aplicar mesmo assim]
```

Geração 100% client-side em `copilotExplain.ts` — sem custo extra de IA.

## 9. Histórico de execução — ações reais

Cada execução no histórico ganha menu:
- **Ver detalhes** (timeline com `execution_steps` reais)
- **Reproduzir** (replay visual no canvas)
- **Duplicar como novo workflow** ← novo
- **Exportar JSON** (input/output completo de todos os steps) ← novo
- **Comparar com execução X** (diff side-by-side de outputs) ← novo

## 10. Debug Pro de verdade

Painel de debug por nó:
- Tab **Input** / **Output** / **Logs** / **Headers**
- Botão **Copiar JSON** (clipboard)
- Botão **Exportar como cURL** (para webhooks)
- Comparador de execuções: dropdown "Comparar com #142" → highlight de diferenças

## 11. Tratamento dos modos de falha que você listou

| Falha | Solução implementada |
|---|---|
| OpenAI mal configurado | `testCredential` antes de cada run; bloqueia se `is_valid=false` |
| RSS vazio | Status `EMPTY_RESULT` + warning amarelo, não success verde |
| Webhook falha | Retry 3x com backoff; após esgotar → `error` + log completo do response |
| Execução duplicada | Advisory lock por workflow_id |
| Resposta inesperada do node anterior | Schema validation entre nós (Zod por tipo de output) |

## 12. Fila simples (sem Redis)

Para Fase 1, fila é **in-database**:

```text
execution_queue
  id, workflow_id, user_id, mode, status ('queued'|'running'|'done'),
  priority int default 0, created_at, started_at
```

Server function `enqueueExecution` insere; cron `process_queue` (rodando a cada 30s via pg_cron) pega o próximo `queued`, marca `running`, chama `executeWorkflow`. Mais simples que Redis e suficiente pra começar.

Limite: **1 execução simultânea por usuário** na beta. UI mostra posição na fila.

## Arquivos novos/alterados (delta sobre v4)

```text
NOVOS:
+ supabase/migrations/...add_execution_engine.sql
    - execution_steps, execution_queue, advisory_lock helpers
+ src/lib/engine/executor.ts                       (orquestrador)
+ src/lib/engine/handlers/rss.ts
+ src/lib/engine/handlers/openai.ts
+ src/lib/engine/handlers/webhook.ts
+ src/lib/engine/topologicalSort.ts
+ src/lib/engine/retryPolicy.ts
+ src/lib/engine/schemaValidation.ts
+ src/lib/engine/executor.functions.ts             (createServerFn wrappers)
+ src/routes/api/public/cron-process-queue.ts      (cron endpoint, HMAC)
+ src/components/workflow/ExecutionQueueBadge.tsx
+ src/components/workflow/DebugCompareDialog.tsx

ALTERADOS:
~ src/components/workflow/ModeToggle.tsx           (Produção beta + bloqueio demo)
~ src/components/workflow/StatusLegendPanel.tsx    (separar simulado vs real)
~ src/components/workflow/ExecutionHistoryPanel.tsx (duplicar/exportar/comparar)
~ src/components/workflow/AIInterpretationPanel.tsx ("Por que posso estar errado")
~ src/components/credentials/CredentialModal.tsx   (testCredential antes de salvar)
~ src/store/workflowStore.ts                       (selectors granulares)
~ src/store/executionStore.ts                      (idem + lock state)
~ src/lib/copilotExplain.ts                        (gera lista de incertezas)
~ src/lib/validation/rateLimit.ts                  (texto "Estimativa: ...")
~ supabase/migrations/...persistence.sql           (snapshot bytea + hash + cleanup)
```

## Cron + segurança

Endpoint `/api/public/cron-process-queue` valida HMAC com `CRON_SECRET` (novo segredo a pedir). pg_cron chama via `net.http_post` com header assinado. Sem secret válido → 401, sem efeito colateral.

## Fora de escopo (e por quê)

- **Buffer/Instagram/Sheets execução real** — exigem OAuth + monitoramento de rate limit por conta. Continuam em simulação.
- **Fila Redis (Upstash)** — pg_cron + advisory lock cobrem início. Migrar quando passar de ~10 execuções/min.
- **Retry individual por nó na UI** — política é por nó no config, mas re-execução parcial fica para Fase 2.
- **Preview de output antes de publicar** — vira card no histórico com botão "Aprovar e enviar" só quando ativarmos publishers.

## Ordem de implementação (3 PRs)

1. **PR1 — Engine + handlers reais** (executor, 3 handlers, execution_steps, lock, toggle Produção beta funcional).
2. **PR2 — Fila + cron + credenciais com teste real** (queue, cron endpoint, testCredential, bloqueio demo).
3. **PR3 — Polish** (selectors, debug compare/export, copilot "por que posso errar", duplicar execução, cleanup de snapshots).

Quer que eu comece pelo PR1?

