

# Plano: remover Joinville + sincronização total em tempo real

## Parte 1 — Remover Joinville (genericizar)

Toda referência geográfica passa a vir do **perfil do usuário** (`user_content_profile.niche`, `target_audience`, `signature_phrases`). Sem fallbacks com cidade hard-coded.

### Arquivos editados

| Arquivo | Mudança |
|---|---|
| `supabase/functions/auto-pilot-generate/index.ts` | Linhas 2, 47, 199, 206, 217, 249 — remover "Joinville/SC", `FIXED_HASHTAGS` vira `[]`, fallback de niche vira `"DSV Soluções — Recuperação de Crédito"`, prompt sem instrução geográfica. |
| `supabase/functions/regenerate-post/index.ts` | Linhas 42, 48 — fallback genérico, prompt sem cidade. |
| `supabase/functions/generate-post-ai/index.ts` | Linhas 214, 266 — fallback e system prompt sem cidade. |
| `supabase/functions/analyze-site/index.ts` | Linha 39 — exemplo do `local_market` muda de `"Joinville/SC"` para `"São Paulo/SP"` (apenas exemplo de schema). |
| `src/routes/agenda.settings.tsx` | Linhas 170, 188, 198 — placeholders neutros: `"Ex.: Recuperação de crédito"`, `"Ex.: Adultos 28-55 com nome negativado"`, `"DSV Soluções\nPagamento antes do protocolo"`. |
| `src/components/templates/dsvTemplateDefinitions.ts` | Reescrever as 6 captions e arrays de hashtags removendo "Joinville", "Joinville/SC", "#CreditoJoinville", "#FinancasJoinville". Substituir por linguagem regional neutra (ex.: "Atendemos presencialmente"; hashtags `#RecuperacaoDeCredito`, `#LimpaNome`, `#NomeLimpo`, `#DSVSolucoes`). Texto da template "Vida Nova" passa de "200 famílias de Joinville" para "200 famílias". |

Resultado: a cidade só aparece se o usuário escrever no perfil. Tudo o que o app gera respeita esse perfil dinamicamente.

## Parte 2 — Sincronização em tempo real (toda a ferramenta)

Hoje o app só escuta realtime em `instagram_posts`. Tudo mais (Make.com, configurações, perfil de conteúdo, autopilot) usa **polling** ou **invalidate manual após mutation**, então mudanças feitas em outra aba/dispositivo/serviço externo demoram a aparecer.

### O que vamos sincronizar via Supabase Realtime

| Tabela | Quem invalida | Por quê |
|---|---|---|
| `profiles` | `["profile"]` | Estado de conexão Make (`buffer_connected`), timezone, autopilot toggle. |
| `auto_pilot_config` | `["autopilot-config"]` | Horários, mix, modo econômico — mudanças refletem na hora. |
| `user_content_profile` | `["content-profile"]` | Nicho, tom de voz, paleta — afeta toda geração de IA. |
| `autopilot_runs` | `["autopilot-runs"]` | Mostrar última execução do cron sem F5. |
| `post_templates` | `["templates"]` | Templates editados em outra aba aparecem na lista. |
| `hashtag_performance` | `["hashtag-perf"]` | Performance atualiza após callback do Make. |
| `instagram_posts` | `["posts"]` (já existe) | Mantém. |

### Implementação

**Novo hook unificado** em `src/lib/agenda-api.ts`:

```ts
export function useGlobalRealtimeSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel("global-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" },
          () => qc.invalidateQueries({ queryKey: ["profile"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "auto_pilot_config" },
          () => qc.invalidateQueries({ queryKey: ["autopilot-config"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "user_content_profile" },
          () => qc.invalidateQueries({ queryKey: ["content-profile"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "autopilot_runs" },
          () => qc.invalidateQueries({ queryKey: ["autopilot-runs"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "post_templates" },
          () => qc.invalidateQueries({ queryKey: ["templates"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "hashtag_performance" },
          () => qc.invalidateQueries({ queryKey: ["hashtag-perf"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "instagram_posts" },
          () => {
            qc.invalidateQueries({ queryKey: ["posts"] });
            qc.invalidateQueries({ queryKey: ["pending-approval"] });
            qc.invalidateQueries({ queryKey: ["pending-approval-count"] });
          })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);
}
```

Chamado **uma única vez** em `src/routes/agenda.tsx` (layout de toda a área `/agenda/*`). Isso aposenta os hooks `useRealtimePosts`, `usePendingApproval` (a parte do channel) e cobre todas as rotas filhas automaticamente.

### Migration: habilitar Realtime nas tabelas

```sql
ALTER TABLE public.profiles               REPLICA IDENTITY FULL;
ALTER TABLE public.auto_pilot_config      REPLICA IDENTITY FULL;
ALTER TABLE public.user_content_profile   REPLICA IDENTITY FULL;
ALTER TABLE public.autopilot_runs         REPLICA IDENTITY FULL;
ALTER TABLE public.post_templates         REPLICA IDENTITY FULL;
ALTER TABLE public.hashtag_performance    REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE
  public.profiles,
  public.auto_pilot_config,
  public.user_content_profile,
  public.autopilot_runs,
  public.post_templates,
  public.hashtag_performance;
```

(`instagram_posts` já está no realtime.)

### Make.com / infra-status — manter polling, mas mais inteligente

`/api/public/hooks/infra-status` lê de tabelas + cron, não tem Realtime de cron. Mantemos polling, mas:

- **`MakeStatusCard`** e **`MakeHealthLED`**: migram de `useState + setInterval` para **TanStack Query** com `refetchInterval: 30_000` + `refetchOnWindowFocus: true`. Quando o usuário volta para a aba, atualiza imediatamente. Cache compartilhado entre os dois componentes (uma única requisição).
- Novo hook: `useInfraStatus()` em `src/lib/agenda-api.ts` com `queryKey: ["infra-status"]`.
- `BufferConnectionBanner` já consome `useProfile()` que agora atualiza em tempo real → quando Make conectar, banner some sozinho.

### Resultado final do "tempo real"

- Mudei o tom de voz nas configurações em outra aba → painel de geração reflete na hora.
- Make enviou callback → status, banner e LED mudam em ≤30s sem F5.
- Autopilot rodou no servidor → "Última execução" aparece automaticamente.
- Editei template em outra sessão → aparece na lista sem recarregar.
- Outro dispositivo aprovou um post → contador de pendentes some na hora.

## Resumo executivo (não-técnico)

1. **Joinville desaparece da ferramenta.** Templates, prompts e placeholders ficam neutros. A cidade só aparece se você escrever ela no seu perfil de conteúdo.
2. **Tudo atualiza sozinho.** Mudanças em configurações, perfil, templates, posts, status do Make e execuções do autopilot aparecem em tempo real em todas as abas/dispositivos abertos, sem precisar dar F5.
3. **Make fica mais responsivo:** quando você volta para a aba, o status atualiza na hora; e o banner de "conectado" some automaticamente assim que a integração for detectada.

