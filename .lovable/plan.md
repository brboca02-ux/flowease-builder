## Diagnóstico inicial confirmado

Não vou publicar nem alterar provider. A auditoria de leitura já mostrou um ponto crítico: existem dois caminhos de renderização diferentes no Acelera IA, e as últimas correções foram feitas principalmente no caminho avançado, não no caminho simplificado “Passo 4/5” que o usuário provavelmente testou.

## Árvore real de execução encontrada

### Caminho simplificado — tela “Resultado Final” real

```text
/agenda/acelera-ia
└─ src/routes/agenda.acelera-ia.tsx
   └─ AceleraRoute()
      └─ <AceleraIAPanel />
         └─ renderSimplifiedFlow()
            ├─ Passo 3: escolha formato/modelo
            │  └─ onClick model
            │     ├─ setSelectedModel(model)
            │     ├─ setSelectedTemplate(...)
            │     ├─ setUseAI(model.type !== "deterministic")
            │     └─ setCurrentStep(4)
            │
            ├─ Passo 4: botão de geração
            │  └─ Button "Gerar Post Nativo" / "Gerar 3 Opções"
            │     └─ onClick
            │        ├─ setCount(1)
            │        ├─ handleConfirmGenerate({ count: requestedCount })
            │        └─ setCurrentStep(5)
            │
            ├─ handleConfirmGenerate()
            │  └─ start(...) de useAceleraBatch()
            │
            ├─ src/lib/acelera-api.ts
            │  └─ useAceleraBatch().start()
            │     ├─ supabase.functions.invoke("create-creative-batch")
            │     ├─ se não completedImmediately:
            │     │  └─ supabase.functions.invoke("process-creative-jobs")
            │     └─ useEffect realtime/syncAll()
            │        ├─ lê creative_batches
            │        ├─ lê creative_jobs
            │        └─ monta slots[]
            │
            ├─ supabase/functions/create-creative-batch/index.ts
            │  └─ cria rows em public.creative_jobs
            │
            ├─ supabase/functions/process-creative-jobs/index.ts
            │  └─ processa public.creative_jobs
            │     ├─ provider único: ["lovable"]
            │     ├─ salva image_url quando imagem IA existe
            │     └─ atualiza status/provider/completed_at
            │
            └─ Passo 5: Resultado Final
               └─ src/components/acelera/AceleraIAPanel.tsx linhas 792-983
                  └─ renderer inline dentro do próprio AceleraIAPanel
                     ├─ badge "Pronto" baseado só em status
                     ├─ renderiza imagem só se slot.imageUrl existir
                     ├─ não usa resolveImageUrl()
                     ├─ não controla onLoad/onError
                     ├─ não abre CreativePreviewModal
                     └─ não usa CreativeCard.tsx
```

### Caminho avançado — onde CreativeCard é usado

```text
AceleraIAPanel modo avançado
└─ activeTab === "active"
   └─ <CreativeGrid />
      └─ src/components/acelera/CreativeGrid.tsx
         └─ <CreativeCard />
            └─ src/components/acelera/CreativeCard.tsx
               ├─ contém resolveImageUrl()
               ├─ contém [final-render-debug]
               ├─ contém tratamento de onLoad/onError
               └─ contém string "Formato não suportado"

Clique no card avançado
└─ onPreviewSlot()
   └─ setZoomSlot(s)
      └─ <CreativePreviewModal />
         └─ src/components/acelera/CreativePreviewModal.tsx
```

## Confirmação sobre CreativeCard.tsx

`CreativeCard.tsx` é usado somente via:

- `src/components/acelera/CreativeGrid.tsx`
- renderizado em `AceleraIAPanel.tsx` quando `activeTab === "active"`
- isso corresponde ao modo avançado / aba “Ativo”, não ao Passo 5 simplificado “Resultado Final”.

No Passo 5 simplificado, o card final é renderizado inline em:

- `src/components/acelera/AceleraIAPanel.tsx`, linhas 792-983

Portanto: corrigir apenas `CreativeCard.tsx` não garante mudança na tela real “Resultado Final”.

## Origem exata de “Formato não suportado”

Única ocorrência encontrada no código:

- arquivo: `src/components/acelera/CreativeCard.tsx`
- linha: 169
- função: `CreativeCard()`
- condição aproximada:

```text
(status completed/done ou processing/error)
└─ sem hasImage
   └─ sem resultContent deterministic/renderizável
      └─ isCompleted === true
         └─ mostra "Formato não suportado"
```

Objeto envolvido no fallback:

```ts
slot: BatchSlotEvent
```

Campos avaliados hoje nesse componente:

- `slot.imageUrl`
- `slot.image_url`
- `slot.media_url`
- `slot.mediaUrl`
- `slot.resultContent?.imageUrl`
- `slot.resultContent?.image_url`
- `slot.resultContent?.media_url`
- `slot.result?.imageUrl`
- `slot.result?.image_url`
- `slot.result?.media_url`

Mas, reforçando: essa mensagem vem do componente avançado. O Passo 5 simplificado não contém essa string; nele o fallback atual é “Conteúdo Disponível” ou “Falha na Visualização”.

## Comparação de jobId e dados reais recentes

Consulta recente em `public.creative_jobs` mostrou um job completo sem imagem:

```text
jobId: ef918f2f-e4a1-46fb-976c-87fa1ee92908
batchId: 4981b08c-4c5f-4c0c-be6d-be45bcd882ee
slot_index: 0
status: completed
provider: NULL
image_url: NULL
result_content.type: image
template_id: tpl-tweet-print
created_at: 2026-05-08 14:31:04 UTC
```

Payload desse job:

```json
{
  "result_content": {
    "type": "image",
    "title": "...",
    "caption": "...",
    "metadata": {
      "engine": "deterministic",
      "formula": "pas"
    }
  },
  "layout_spec": {
    "template_id": "tpl-tweet-print",
    "render_config": {
      "headline": "Bastidores de quem entende do assunto",
      "cta": "Saiba mais"
    }
  }
}
```

Esse payload explica uma falha real: o job está `completed`, mas não tem `image_url`; além disso, `result_content.type` é `image`, não `deterministic`, e não contém `headline/body/content`. O renderer do Passo 5 não consegue renderizar uma imagem real nem cai no `DeterministicRenderer`.

Também existem jobs Lovable antigos com `image_url` válido e Storage válido:

```text
provider: lovable
image_url: .../acelera-creatives/...png
storage size: 1.2MB–1.4MB
mime: image/png
```

Mas o job mais recente testado/visível não é esse tipo de job: ele foi completado sem imagem.

## Storage validado parcialmente

Bucket verificado:

```text
bucket: acelera-creatives
arquivos recentes:
- size > 1MB
- mime image/png
- extensão .png
```

Há arquivos válidos no Storage, mas o job recente completo que corresponde ao fluxo atual não aponta para nenhum arquivo.

## Ambiente e cache

- O código auditado está no workspace/preview atual.
- Não encontrei `serviceWorker`, `navigator.serviceWorker`, `workbox`, `registerSW` ou `vite-plugin-pwa`; então não há evidência de service worker próprio interferindo.
- O browser de teste abriu a rota de preview e caiu no onboarding, então ainda não há prova visual final de geração real nessa sessão.
- A produção publicada pode estar em commit anterior ao workspace atual. Como você pediu, não haverá publicação sem diagnóstico e prova visual.
- Limpar `localStorage/cache` pode ser necessário para resetar onboarding/estado do fluxo, mas isso não explica sozinho o bug: o problema principal é que o Passo 5 simplificado usa outro renderer.

## Arquivos que precisam ser alterados se você aprovar a correção

### 1. `src/components/acelera/AceleraIAPanel.tsx`

Corrigir o renderer real do Passo 5 simplificado:

- adicionar log DEV `[final-card-job]` dentro do card inline do Resultado Final;
- adicionar log DEV `[render-source]` com `component: "AceleraIAPanel.Step5FinalCard"`;
- resolver imagem com função única, não só `slot.imageUrl`;
- renderizar imagem antes de avaliar `format/type/template`;
- controlar `onLoad/onError`;
- não exibir “Pronto” só por `status`; só exibir quando a imagem carregar ou quando deterministic renderizar com sucesso;
- preservar imagem anterior durante retry;
- fazer o card abrir o modal com `setZoomSlot(slot)`.

### 2. Criar ou mover função compartilhada de URL

Hoje existe `resolveImageUrl()` duplicado em `CreativeCard.tsx` e `CreativePreviewModal.tsx`. O correto é criar uma função única, por exemplo:

```text
src/lib/image-normalizer.ts
```

Ela deve cobrir:

- `imageUrl`
- `image_url`
- `media_url`
- `mediaUrl`
- `result.imageUrl`
- `result.image_url`
- `result.media_url`
- `resultContent.imageUrl`
- `resultContent.image_url`
- `resultContent.media_url`

E ser usada por:

- `AceleraIAPanel.tsx` no Passo 5 real
- `CreativeCard.tsx`
- `CreativePreviewModal.tsx`

### 3. `src/components/acelera/CreativePreviewModal.tsx`

O modal hoje calcula `imageUrl`, mas no render visual usa `slot.imageUrl` diretamente na linha 215. Isso precisa ser trocado para a URL normalizada.

### 4. `supabase/functions/create-creative-batch/index.ts`

Há uma inconsistência provável no modo sem IA/determinístico:

```ts
result_content: {
  type: "image",
  title,
  caption,
  metadata: { engine: "deterministic" }
}
```

Esse objeto não é imagem real e também não é compatível com o `DeterministicRenderer` atual. Sem mudar provider, há duas opções seguras:

- se o modelo for IA Image, garantir `useAI: true` e não completar sem `image_url`;
- se o modelo for deterministic, gravar `result_content.type = "deterministic"` com campos que o renderer realmente entende.

Essa alteração não mexe no provider e não reativa Gemini/OpenAI/Stability/Replicate.

## Plano de correção após aprovação

1. **Instrumentar o caminho real**
   - Adicionar logs DEV no card inline do Passo 5:
     - `[render-source]`
     - `[final-card-job]`
     - `[final-render-debug]`
   - Manter logs também em `CreativeCard` para confirmar se ele aparece ou não.

2. **Centralizar normalização de imagem**
   - Usar uma única função `resolveImageUrl(item)` compartilhada.
   - Aplicar no Passo 5, no `CreativeCard` e no modal.

3. **Corrigir o renderer real do Resultado Final**
   - No Passo 5, priorizar qualquer URL de imagem válida antes de `type/format/template`.
   - Se imagem existir, renderizar `<img>` e controlar `onLoad/onError`.
   - Mostrar status visual “Pronto” somente depois do carregamento real.
   - Se a imagem falhar, mostrar: “Imagem gerada, mas não foi possível carregar o preview.”

4. **Corrigir o modal real**
   - Fazer o card do Passo 5 abrir o `CreativePreviewModal`.
   - Fazer o modal usar a URL normalizada, não apenas `slot.imageUrl`.

5. **Corrigir retry sem apagar imagem anterior**
   - Garantir que, durante retry, a imagem anterior permaneça no slot enquanto o novo job processa.
   - Se o retry falhar, manter imagem anterior e mostrar erro amigável.

6. **Corrigir payload determinístico incompatível**
   - Ajustar o conteúdo criado em `create-creative-batch` para não gerar `completed + type:image + image_url:null`.
   - Determinístico deve ir para renderer determinístico; IA image só deve concluir com `image_url` real.

7. **Teste visual obrigatório antes de publicar**
   - Limpar estado local se necessário.
   - Gerar imagem real no Passo 4.
   - Confirmar no console o componente real:
     - `[render-source] component: "AceleraIAPanel.Step5FinalCard"`
   - Confirmar:
     - imagem aparece no Resultado Final;
     - não aparece “Formato não suportado”;
     - “Pronto” só aparece após `onLoad`;
     - modal abre com a imagem;
     - reload mantém imagem;
     - jobId do card bate com `creative_jobs.id`;
     - Storage tem arquivo existente, `size > 1000`, `Content-Type image/*`, extensão aceita.

## O que não será feito

- Não mudar provider.
- Não reativar Gemini, OpenAI, Stability ou Replicate.
- Não alterar autenticação.
- Não publicar nova versão até a prova visual passar.
- Não afirmar sucesso sem imagem visível para o usuário.