# Formatos (Reels/Carrossel) + Módulo "Curva do Medo" DSV

Implementação em 3 frentes: **(A) Formatos completos**, **(B) Refinamento de texto agressivo (Pain Injection)** e **(C) Curva do Medo / Gatilhos psicológicos**.

---

## A. Suporte a Carrossel + Reels em todo o fluxo

### A.1 Migration — adicionar `carousel` ao enum `post_type`

```sql
ALTER TYPE public.post_type ADD VALUE IF NOT EXISTS 'carousel';
```

Não muda `feed/reels/story` existentes — só estende. `instagram_posts.post_type` continua como coluna de persistência (já é). O webhook do Make recebe esse valor e roteia para Vídeo/Álbum/Imagem.

### A.2 Editar `src/routes/agenda.aprovacao.tsx` — Tabs de formato

- Adiciono **acima da linha de categorias** uma faixa de tabs:
`Todos · 🖼️ Feed · 🎬 Reels · 🗂️ Carrossel · 📱 Story`
- Estado novo `formatFilter: PostType | "all"` combinado ao filtro de categoria existente (ambos aplicados juntos).
- Cada chip mostra contagem real: `posts.filter(p => p.post_type === f).length`.

### A.3 No `ApprovalCard` — botão "Mudar formato"

Pequeno `Select` ao lado das ações (`Aprovar / Rascunho / Regenerar`):

```
Formato: [ Feed ▾ ]   ← Feed | Reels | Carrossel | Story
```

Salva via `useUpdatePost` em `post_type` (persistência garantida). Toast: "Formato atualizado para Carrossel".

### A.4 `InstagramMockup` — molduras dinâmicas

- **Reels** → `aspect-[9/16]` + overlay com ícone Reels, contador de views fake e barra de áudio.
- **Carrossel** → `aspect-[4/5]` + **setas laterais** `ChevronLeft/Right`, bolinhas de paginação no rodapé (5 dots) e badge "1/5" no canto.
- **Feed/Story** → mantém atual.
Adiciono `postType: "feed" | "reels" | "story" | "carousel"` no componente.

### A.5 `SuggestionsCard` — bloco de geração condicional ao formato

Ao detectar `post.post_type`:

- **Carrossel** → botão **"📑 Gerar roteiro de 5-7 slides"** (copia template estruturado: Slide 1 = Hook, 2-5 = Desenvolvimento, 6 = Prova, 7 = CTA — tudo na paleta DSV navy/gold).
- **Reels** → botão **"🎬 Gerar script Hook/Body/CTA (15-30s)"** (usa `buildHeygenScript` já existente, refinado).
- **Feed/Story** → mantém prompt de imagem padrão.

Novas funções em `src/lib/dsv-prompts.ts`:

- `buildCarouselScript(post)` → 7 slides com hook de medo + CTA DSV.
- `buildReelsScript(post)` → roteiro vertical 25s.

---

## B. Módulo de Refinamento "DSV Pain Injection"

### B.1 Estender o edge function `regenerate-post`

Adicionar 5 novos `hint`s ao `HINT_PROMPTS`:


| Hint         | Prompt enviado ao Gemini                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aggressive` | "Reescreva MAIS AGRESSIVO. Use urgência, escassez, perda potencial. Quebre objeções com firmeza."                                                                                     |
| `pain`       | "AUMENTE A DOR. Substitua termos neutros por palavras de impacto: sufoco, refém, armadilha, perda de sono, banco te vigiando."                                                        |
| `direct`     | "Mais DIRETO. Corte preenchimento. Estrutura: Problema → Solução DSV → CTA. Sem floreio."                                                                                             |
| `seller`     | "MENOS BONITO, MAIS VENDEDOR. 80% do texto deve ser CTA + perda potencial se não agir AGORA."                                                                                         |
| `fear_curve` | "Aplique a CURVA DO MEDO em 3 atos: 1) ALERTA ('o banco já sabe que…') 2) ESCALADA ('em 48h os juros vão…') 3) ALÍVIO DSV ('nós paramos o relógio agora'). Hook obrigatório de medo." |


### B.2 No `ApprovalCard` — Quick Actions de refinamento

Nova **linha de ações secundária** abaixo dos botões principais, em fundo navy/gold sutil:

```
🔥 Refinar para conversão:
[ 💀 Curva do Medo ] [ ⚡ Mais agressivo ] [ 🩸 Aumentar a dor ]
[ 🎯 Direto e vendedor ] [ ✂️ Menos bonito ]
```

Cada botão chama `useRegeneratePost({ post_id, hint: 'fear_curve' | 'aggressive' | ... })` → abre o `CompareDialog` existente com diff antes/depois → user aceita ou mantém. Aceitar salva via `useApplyRegenerate`.

### B.3 Gerador de 3 títulos alternativos

Botão **"💡 3 hooks alternativos"** (também via `regenerate-post` com hint novo `headlines_only`). Edge function retorna `{ headlines: [string, string, string] }`. UI mostra os 3 num popover; clique aplica como `title`.

Atualizo `RegenerateResult` para suportar `headlines?: string[]`.

### B.4 Salvar refinamentos como Rascunho ("acumular munição")

No `CompareDialog`, adicionar 3º botão: **"💾 Salvar como rascunho"** — duplica o post (novo registro `instagram_posts` com `status='draft'`, `pending_approval=false`, `scheduled_at=null`, copiando `title/caption/hashtags` da versão `next`). Toast: "Rascunho salvo · ver em /agenda/rascunhos".

### B.5 `buildImagePrompt` contextual à dor

Em `src/lib/dsv-prompts.ts`, adicionar parâmetro opcional `mode?: "default" | "fear" | "fear_curve"`:

- `fear` → metáforas de tensão: "Locked bank vault gates, dramatic shadows, golden key falling, tense atmosphere".
- `fear_curve` → contraste dramático: "Heavy dark shadows on left half (financial darkness) transitioning to intense golden light on right (DSV salvation), cinematic split composition".
- Mantém paleta navy `#0A1F44` + gold `#C9A227`.

`SuggestionsCard` ganha 3º botão "🎨 Imagem da tensão (Curva do Medo)" que copia `buildImagePrompt(post, "fear_curve")`.

---

## C. Sugestões inteligentes no painel de melhorias

Em `buildSuggestions(post)` (`SuggestionsCard.tsx`), adiciono 2 heurísticas novas:

1. **Falta gatilho de urgência** — se caption não contém regex `/agora|hoje|últim|vagas|limitad|48h|urgente|antes que/i`:
  → Tip: *"Faltou gatilho de urgência. Tente: 'Vagas limitadas para abril' ou 'Antes que o bloqueio aconteça'."*
2. **Texto institucional demais** — se >3 ocorrências de palavras neutras (`solução, atendimento, serviço, profissional, qualidade`):
  → Tip: *"Tom muito institucional. Clique em 'Aumentar a dor' para reescrever com impacto."*

---

## Arquivos tocados


| Arquivo                                       | Ação                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **migration** `add_carousel_post_type.sql`    | nova — `ALTER TYPE post_type ADD VALUE 'carousel'`                                                                                               |
| `src/lib/dsv-prompts.ts`                      | editar — `buildImagePrompt(post, mode?)`, novos `buildCarouselScript`, `buildReelsScript`                                                        |
| `src/components/agenda/InstagramMockup.tsx`   | editar — molduras Reels (9:16 + overlay) e Carrossel (setas + dots)                                                                              |
| `src/components/agenda/SuggestionsCard.tsx`   | editar — botões condicionais por formato + novo prompt "Imagem da tensão"                                                                        |
| `src/routes/agenda.aprovacao.tsx`             | editar — tabs de formato + select "Mudar formato" + linha de Quick Actions DSV Pain + botão "3 hooks" + opção "Salvar rascunho" no CompareDialog |
| `supabase/functions/regenerate-post/index.ts` | editar — 5 hints novos + branch `headlines_only` retornando array de 3                                                                           |
| `src/lib/agenda-api.ts`                       | editar — estender `RegenerateResult` com `headlines?: string[]`, novo `useDuplicateAsDraft`                                                      |


---

## Resultado esperado

1. Em `/agenda/aprovacao` aparecem **tabs de formato** (Feed/Reels/Carrossel/Story) acima das categorias.
2. Cada card tem **select de formato** que persiste em `post_type` — Make recebe correto.
3. Mockup muda visualmente: Reels = vertical com overlay, Carrossel = setas laterais + paginação.
4. `SuggestionsCard` mostra o **botão certo por formato** (roteiro de 5-7 slides para Carrossel, Hook/Body/CTA para Reels).
5. Linha de **Pain Injection** com 5 botões reescreve o texto via IA (incluindo Curva do Medo de 3 atos).
6. Botão **3 hooks alternativos** entrega 3 títulos agressivos para escolher.
7. Pode **salvar como rascunho** qualquer versão refinada — acumula munição.
8. Prompt de imagem ganha modo "tensão" com contraste dramático navy↔gold.

// 1. Migration ATÔMICA (PRIORIDADE #1)

-- migration/20241201_add_carousel.sql

DO $$

BEGIN

  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'carousel' AND enumtypid = 'post_type'::regtype) THEN

    ALTER TYPE [public.post](http://public.post)_type ADD VALUE 'carousel';

  END IF;

END $$;

// 2. Tabs PREMIUM com virtualização

// src/components/FormatTabs.tsx

const FormatTabs = ({ posts, filters, onFilter }) => {

  const counts = useMemo(() => {

    const cache = { all: posts.length };

    ['feed', 'reels', 'carousel', 'story'].forEach(type => {

      cache[type] = posts.filter(p => [p.post](http://p.post)_type === type).length;

    });

    return cache;

  }, [posts]);

  return (

    <TabList 

      tabs={[

        { id: 'all', label: 'Todos', count: counts.all, icon: '📊' },

        { id: 'feed', label: 'Feed', count: counts.feed, icon: '🖼️' },

        // ...

      ]}

      activeId={filters.format}

      onChange={onFilter}

      className="premium-tabs" // underline animado + scale

    />

  );

};

// 3. ApprovalCard com validação em tempo real

const FormatSwitcher = ({ post, onChange }) => {

  const [targetFormat, setTarget] = useState([post.post](http://post.post)_type);

  const canChange = useValidator([post.media](http://post.media), targetFormat); // 1 linha, 10 validações

  return (

    <Popover>

      <Button disabled={!canChange}>🗂️ {targetFormat}</Button>

      <FormatMenu 

        current={targetFormat}

        onSelect={safeUpdatePost} // com optimistic + rollback

      />

    </Popover>

  );

};

1. Skeleton loading nos tabs

2. Debounce 300ms nos filtros compostos

3. Empty states: "No reels pending approval ✨"

4. Mobile: Horizontal scroll com snap + badges

5. Dark mode consistente

1. Make webhook com dead letter queue

2. Instagram rate limit backoff exponencial  

3. Media validation pré-upload

4. Carrossel auto-split >10 imagens

"Implemente COMPLETO o módulo A (Carrossel support) seguindo EXATAMENTE:

1. Migration ATÔMICA (código acima)

2. FormatTabs.tsx PREMIUM (código acima) 

3. ApprovalCard com FormatSwitcher + validação

4. Zustand store para filtros compostos

5. Mobile-first responsive

6. Skeleton loading + empty states

7. Testes para edge cases (0 posts, slow network)

MANTENHA meu código existente. Adicione apenas o novo.

GERE ARQUIVO POR ARQUIVO com imports completos.

"

**Depois**: "Agora implemente B (Pain Injection) + C (Curva do Medo) seguindo mesma qualidade"