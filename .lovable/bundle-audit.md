# Bloco G — Auditoria Real de Bundle (relatório executivo)

Data: 2026-04-24 · Build de produção (`ANALYZE=1 vite build`)

## 1. Como rodar a auditoria localmente

```bash
ANALYZE=1 npx vite build
# saída: /tmp/bundle-stats/client.html  (treemap visual)
#        /tmp/bundle-stats/client.json  (raw data)
```

`vite.config.ts` ativa `rollup-plugin-visualizer` apenas quando `ANALYZE=1`.
Em dev e em build normal, **zero overhead**.

## 2. Pesos reais — client bundle (gzip)

| Métrica | Valor |
|---|---|
| Total chunks | **116** |
| Soma raw | 1671 KB |
| Soma gzip | **542 KB** |
| Entry (`index-*.js`) | 663 KB raw / **193.9 KB gzip** |
| 2º maior (`fluxos-*.js`) | 229 KB raw / **74.3 KB gzip** |
| 3º maior (`proxy-*.js`) | 119 KB raw / **38.8 KB gzip** |

## 3. Distribuição de libs por chunk (verificada via grep no JS minificado)

| Lib | Onde aparece | Veredito |
|---|---|---|
| `lucide-react` | 81 chunks (1 ícone por arquivo) | ✅ tree-shaking funcionando perfeitamente |
| `framer-motion` | minificada no entry | ⚠️ ~15-25 KB gzip embutidos no entry |
| `date-fns` | só `index-B73ZK5Ie.js` (5.8 KB gzip) | ✅ uso pontual (formatDistanceToNow) |
| `date-fns-tz` | sem chunk próprio detectável | ✅ tree-shaken para timezone helpers |
| `@xyflow/react` | só `fluxos-CW_daw0c.js` (74 KB) | ✅ isolado por rota — não polui /agenda |
| `@supabase/supabase-js` | entry | ✅ esperado (auth global) |
| `@tanstack/react-query` | entry | ✅ provider global |
| `sonner`, `zod` | entry | ✅ esperado |
| Modais lazy do Acelera | chunks próprios (1.3-1.6 KB cada) | ✅ confirmado |

## 4. Lazy loading do AceleraIAPanel — VALIDADO

Os 3 componentes pesados estão em chunks próprios e o `agenda.acelera-ia` os
referencia **apenas via string de import dinâmico** (não inline):

| Modal | Chunk gerado | Status no `agenda.acelera-ia` |
|---|---|---|
| `JobLogsViewer` | `JobLogsViewer-H2OfqLKw.js` (1.3 KB gzip) | dynamic ✓ · inline ✗ |
| `PromptPreviewModal` | `PromptPreviewModal-C5X6oY7w.js` (1.6 KB gzip) | dynamic ✓ · inline ✗ |
| `CreativePreviewModal` | `CreativePreviewModal-CKQmh9uU.js` (1.6 KB gzip) | dynamic ✓ · inline ✗ |

**Conclusão**: a rota Acelera baixa apenas 13.7 KB gzip + ~4.5 KB nas modais
quando o usuário interage. Sem carregamento antecipado.

## 5. Revisão crítica dos índices do Bloco F

Após auditoria de **todas** as queries reais sobre `creative_job_logs` e
`creative_jobs`, removidos 3 índices sem consumidor:

| Índice | Veredito | Ação |
|---|---|---|
| `idx_creative_job_logs_job_created (job_id, created_at DESC)` | **DUPLICADO** de `idx_creative_job_logs_job` (já existia) | DROP |
| `idx_creative_job_logs_event (event)` | Baixa cardinalidade (~6 valores), nenhuma query filtra por `event` | DROP |
| `idx_creative_job_logs_payload_gin (payload jsonb_path_ops)` | Nenhum operador jsonb (`@>`, `?`, `?|`) usado no código. Encarece INSERT | DROP |
| `idx_creative_jobs_user_finished (user_id, finished_at DESC)` | Usado pela rota `/agenda/acelera-ia/historico` | **MANTIDO** |

Aplicado via migration `Bloco G: Cleanup de índices...`.

## 6. Próximos alvos identificados (opcionais)

1. **Entry 193.9 KB gzip**: aceitável para SaaS, mas pode-se mover
   `framer-motion` (estimado 15-25 KB) e `sonner` para chunks específicos das
   rotas que usam — exigiria `manualChunks` e quebra a heurística do TanStack.
2. **`fluxos-*.js` 74 KB gzip**: dominado por `@xyflow/react`. Já está isolado
   por rota — usuário só paga ao abrir `/fluxos`. Sem ação adicional.
3. **`agenda.aprovacao-*` 15.7 KB**: maior rota de agenda — investigar se
   `PostListSkeleton` + `PostDetailPanel` poderiam ser ainda mais granulares,
   mas o ganho seria <5 KB.
