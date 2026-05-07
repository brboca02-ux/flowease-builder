# Reforço do Modo Simples + Auditoria Lovable-only

A maior parte da spec já está em produção (count=1 forçado, botão "Gerar nova versão", IA `gemini-2.0-flash`, contador por user, DeterministicRenderer, prompt_hash). Este plano fecha apenas as lacunas reais.

## 1. Bloquear `completed` em qualquer fallback

`supabase/functions/process-creative-jobs/index.ts` (linhas 214-256): quando a IA Lovable falha, hoje o job é marcado como `status: "completed", provider: "deterministic-fallback"`. Mudar para:

- `status: "failed"`
- `error_code: "ai_fallback_blocked"`
- `error_message: "Geração bloqueada: IA Lovable indisponível. Tente novamente em instantes."`
- Remover a inserção de `result_content` mock ("CONTEÚDO EM PROCESSAMENTO").
- Manter o `track_ai_usage` com `p_success: false`.

Resultado: o card no painel exibe estado de falha real, sem PNG enganoso.

## 2. Remover provedores de imagem não-Lovable

`process-creative-jobs/index.ts:10` — reduzir `PROVIDERS = ["lovable"]` (remover openai/stability/replicate). As funções `generateWithOpenAI/Stability/Replicate` ficam mortas; podem ser removidas no mesmo passe para não confundir auditoria.

`generateWithLovable` hoje devolve uma URL Unsplash mock (linha 438). Substituir por chamada real ao endpoint de imagem da Lovable AI Gateway (`google/gemini-2.5-flash-image`) ou, se o fluxo Founder Native nunca cai no path de imagem (sempre deterministic), remover o branch e lançar erro explícito caso algum job de imagem chegue a este worker.

## 3. Adicionar `render_hash` à auditoria

Concatenar os campos finais (`headline|quote|highlight|body|template_slug`), gerar SHA-256 truncado em 12 chars, gravar em:

- `creative_jobs.layout_spec.render_hash`
- payload do `creative_system_events` (`job_completed`)
- conteúdo retornado ao Renderer (`resultContent.render_hash`) para exibir como ID secundário no rodapé do print.

## 4. Badge visual "Modo simples"

`src/components/acelera/AceleraIAPanel.tsx`: substituir o subtítulo condicional (linha 640) por um chip dedicado renderizado sempre que `isSimpleMode === true`:

```text
[● Modo simples · 1 imagem por geração]
```

Estilo: pill âmbar com ícone `Sparkles`, alinhado ao topo do painel de setup, próximo ao seletor de objetivo.

## 5. Log exato "[simple-mode] count forced to 1"

`create-creative-batch/index.ts:88` — trocar a string de log atual por exatamente:

```
[simple-mode] count forced to 1 (received N) — visualMode=X
```

Mantém compatibilidade com filtros de monitoramento que a spec pede.

## 6. Critério de aceite (validação manual)

Após o deploy:
1. Abrir Acelera IA → selecionar template Founder Native → clicar gerar.
2. Verificar em `creative_jobs` (último registro): `provider="deterministic-renderer"`, `result_content` com 4 campos, `layout_spec.render_hash` presente.
3. Verificar `ai_usage_counters` (hoje, user atual): `model="google/gemini-2.0-flash"`, `success_count` incrementado, `failed_count=0`.
4. UI mostra o badge âmbar "Modo simples · 1 imagem por geração" e botão "Gerar nova versão".
5. Forçar falha (revogar `LOVABLE_API_KEY` em ambiente de teste) → job vai para `failed` (não `completed`), painel mostra estado de erro com mensagem PT-BR.
