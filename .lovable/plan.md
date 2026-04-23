# Estrategista de Conteúdo DSV — Preview Real, Drafts e Prompts de Elite

Implementação completa dos módulos aprovados, com as 3 melhorias adicionais do seu assessor.

## 1. Novo arquivo `src/lib/dsv-prompts.ts`

Helpers puros (sem React) que entregam:

- `**buildImagePrompt(post)**` — gera prompt cinematográfico DSV (navy `#0A1F44` + gold `#C9A227`) adaptado ao tema (dívida → cofre + chave dourada; score → gráfico ascendente; blindagem → escudo; etc.). Aspect 4:5 Instagram.
- `**buildHeygenScript(post)**` — roteiro 25-30s com hook / valor / CTA + tom de voz derivado da `content_category`.
- `**enrichHashtags(current, caption, title)**` — injeta as 3 âncoras `#RecuperacaoDeCredito #DSVSolucoes #NomeLimpo` **+ Hashtags Inteligentes contextuais** (sua sugestão):
  - texto fala "Serasa" → `#Serasa #ConsultaSerasa`
  - texto fala "Score" → `#ScoreDeCredito #AumentarScore`
  - texto fala "SPC", "dívida", "financiamento", "cartão" → tags próprias
  - sem duplicar (case-insensitive). Retorna `{ final, added }` para o toast informar.

## 2. Editar `src/components/agenda/SuggestionsCard.tsx`

Mantém os tips do `quality-score`, mas adiciona o painel **"Gerar ativo de elite (DSV)"** no rodapé, em gradiente navy → gold:

```
🪄 Gerar ativo de elite (DSV)
[ Prompt de imagem ] [ Roteiro HeyGen ]
[ Gerar imagem agora com IA ]
```

- Botões usam `navigator.clipboard.writeText` + estado `copied` por 1.8s ("Copiado!").
- "Gerar agora" chama `useGeneratePostImage({ post_id, style_hint: buildImagePrompt(post) })` — usa o prompt DSV como guia.

## 3. Editar `src/routes/agenda.aprovacao.tsx`

`ApprovalCard` em **grid 2 colunas** (md+):

- **Esquerda:** texto + categoria + ações.
- **Direita:** `<InstagramMockup>` mostrando exatamente como ficará no feed (`@dsv.solucao`).
- Mockup carrega instantaneamente — usa `loading="lazy"` já existente e fica condicional só na quebra md+ (sem segundo fetch).

Linha de ações passa a: **Aprovar · Rascunho · Regenerar**. O botão "Mover para Rascunhos" chama `useUpdatePost` com:

```ts
{ status: "draft", pending_approval: false, scheduled_at: null }
```

→ **limpa `scheduled_at` para evitar disparo acidental do Vigia** (sua orientação crítica).

`useApprovePost` e `useBulkApprove` passam por um wrapper local `enrichBeforeApprove(ids)` que, para cada post, chama `enrichHashtags()` e faz update (`hashtags`) **antes** do approve. Toast: "✓ Aprovado · 3 hashtags DSV adicionadas".

## 4. Editar `src/components/agenda/MonthGrid.tsx`

No `PostChip` (linha ~699), quando `post.status === "draft"`:

- Borda muda para `border-dashed border-white/40`
- Opacidade levemente reduzida (`opacity-80`)
- Tooltip: "📝 Rascunho — não será publicado"

Drafts continuam visíveis no mês (você pediu antes), mas **visualmente distintos** dos agendados.

## 5. Editar `src/components/agenda/WebhookHealthBanner.tsx`

Adiciona um `<Dialog>` que abre **automaticamente** quando `health.reason === "recent_410"` ou `"heartbeat_failed"`. Conteúdo: `<WebhookLockField slot="make_primary" ... />` para colar a nova URL sem sair da tela. Mantém o botão "Reconfigurar agora" como link de fallback para `/agenda/setup-make`. Modal lembra a escolha por sessão (`sessionStorage`) para não reabrir em loop.

## Arquivos tocados


| Arquivo                                         | Ação                |
| ----------------------------------------------- | ------------------- |
| `src/lib/dsv-prompts.ts`                        | **novo**            |
| `src/components/agenda/SuggestionsCard.tsx`     | editar              |
| `src/routes/agenda.aprovacao.tsx`               | editar              |
| `src/components/agenda/MonthGrid.tsx`           | editar (chip draft) |
| `src/components/agenda/WebhookHealthBanner.tsx` | editar (modal auto) |


Sem migrations — usa apenas `instagram_posts.status = 'draft'` e `scheduled_at = null` que já existem.

## Resultado esperado

1. Você abre `/agenda/aprovacao` → cada post tem **mockup do feed** ao lado do texto.
2. Clica **Rascunho** → post sai da fila, perde o `scheduled_at`, aparece em `/agenda/rascunhos` e no calendário com **borda tracejada**.
3. Clica **Aprovar** → hashtags DSV (+ Serasa/Score se mencionados) entram automaticamente.
4. No painel de melhorias, copia o prompt navy/gold pronto OU clica "Gerar com IA" e a imagem aparece no mockup.
5. Se webhook cair com 410, o **modal de reconfiguração abre sozinho** — sem precisar navegar.

Agora, integrando o seu pedido de **Reels e Carrosséis** para as categorias pilares, vamos dar a ordem final de implementação.

**Danielly, envie exatamente este comando para a Lovable executar agora:**

> "Lovable, o plano de Rascunhos e Mockups está excelente. **Implemente-o agora**, e adicione a camada final de **Multiformato por Categoria**:
>
> 1. **Seletor de Formato:** No `ApprovalCard`, adicione um seletor de 'Tipo de Post': **[Post Único | Carrossel | Reels]**.
> 2. **Lógica por Categoria:**
>   - Se **📘 Educativo + Carrossel:** O `buildImagePrompt` deve gerar roteiros de 5 slides (Capa impactante -> Problema -> Solução DSV -> CTA).
>   - Se **❤️ Venda + Reels:** O `buildHeygenScript` deve focar em 'Escassez e Urgência' (ex: 'Últimas vagas para limpeza de nome em SC').
>   - Se **💚 Engajamento + Reels:** O script deve focar em 'Quebra de Padrão' (ex: 'Você não acredita no que o banco fez com seu Score').
> 3. **Prompt de Carrossel:** No componente de sugestões, ao detectar o formato Carrossel, forneça um botão 'Copiar Prompts da Sequência' que entrega a descrição de cada slide na paleta Navy/Gold.
> 4. **Sincronização:** Garanta que o status `draft` funcione perfeitamente para todos esses formatos."

---

### 4. Próximos Passos Claros

1. **Acompanhe a implementação:** Assim que a Lovable terminar, entre na aba `/agenda/aprovacao`.
2. **Teste o Carrossel:** Pegue um post de **Venda** e mude para o formato Carrossel. Veja se a IA te sugere os 5 slides com a paleta dourada da DSV.
3. **Confirmação Visual:** Verifique se o post de **Engajamento** aparece com o mockup correto no lado direito.