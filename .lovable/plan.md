## Causa raiz

O usuário vê **6 criativos / 3 variações** porque `count=6` é enviado ao backend mesmo em modo Founder Native. Investigação:

- Os templates dinâmicos `tpl-*` (`src/lib/dynamic-templates.ts`) **não possuem campo `format**`.
- Em `AceleraIAPanel.tsx` (linhas 204–207 e 221–222), `isSimpleMode` e `visualMode` são derivados de `selectedTemplate.format`. Como esse campo está vazio para `tpl-*`, `isSimpleMode = false` e `visualMode = "default"`.
- Resultado: o frontend envia `count=6` e o backend (`create-creative-batch`) não entra no caminho `isSimpleMode` (que forçaria `count=1`).
- O backend `process-creative-jobs` já trata corretamente todos os `tpl-*` como `Founder Native Style` (linhas 84–95), por isso os 6 jobs concluem como deterministic — mas são 6 em vez de 1.

Confirmado nos jobs do banco: `template_slug = "tpl-reel_curto-..."` e o batch criou 6 jobs simultâneos.

## Correção

Tratar todo template `tpl-*` como modo simples no frontend, espelhando exatamente a lógica que o backend já aplica.

### 1. `src/components/acelera/AceleraIAPanel.tsx`

a) Atualizar `isSimpleMode` (linha 204):

```ts
const isSimpleMode = useMemo(() => {
  const fmt = selectedTemplate?.format?.toLowerCase() || "";
  const id = selectedTemplate?.id || "";
  // Templates dinâmicos tpl-* sempre são Founder Native (deterministic renderer)
  return fmt.includes("native") || fmt.includes("tweet") || id.startsWith("tpl-");
}, [selectedTemplate]);
```

b) Atualizar a derivação de `visualMode` no `setup` (linhas 221–222) e no payload de `start()` (linhas 431–432) para também respeitar `tpl-*`:

```ts
visualMode: isSimpleMode
  ? (selectedTemplate?.id?.includes("tweet") || selectedTemplate?.format?.toLowerCase()?.includes("tweet")
      ? "tweet_style"
      : "founder_native")
  : "default"
```

c) Forçar `count = 1` no payload enviado ao `start()` quando `isSimpleMode`:

```ts
count: isSimpleMode ? 1 : count,
```

(linha 422). Isso garante que mesmo se o estado local `count` estiver em 6, o backend recebe 1.

### 2. Defesa adicional no backend `supabase/functions/create-creative-batch/index.ts`

Reforçar `isSimpleMode` para também detectar pelo `template_id` recebido, como rede de segurança caso futuros caminhos esqueçam de mandar `visualMode`:

```ts
const tplId = template_id || setup?.template_id || "";
const isSimpleMode =
  body.simple_mode === true ||
  visualMode === "founder_native" ||
  visualMode === "tweet_style" ||
  tplId.startsWith("tpl-");
```

### 3. UI: ajustar contador exibido

Em `AceleraIAPanel.tsx`, onde o cabeçalho mostra "6 CRIATIVOS / 3 VARIAÇÕES" (componente `BatchSummary` chamado nas linhas 814/823/849/862), passar `count={isSimpleMode ? 1 : count}` e `total={isSimpleMode ? 1 : (state.total || count)}` para que o usuário não veja "6 criativos" antes do batch existir.

## Não muda

- Estética / DeterministicRenderer / prompt da IA / Storage.
- Jobs antigos `failed` permanecem como estão (usuário pode reprocessá-los pelo botão "Gerar nova versão").
- `count > 1` continua válido para templates fora do `tpl-*` que não sejam Founder Native/Tweet.

## Critério de aceite

- Selecionar qualquer template `tpl-*` no painel → painel exibe "1 CRIATIVO".
- Clicar em Gerar → `creative_jobs` recebe **1 linha** para o batch.
- Botão "Gerar nova versão" continua sendo a única forma de criar variações adicionais.  
  


Evoluir o deterministic-renderer para pipeline completo: após validar o JSON e renderizar o componente React, gerar automaticamente o PNG via `html-to-image`, fazer upload no Storage e preencher `image_url`. O job só pode receber `status='completed'` após upload concluído com sucesso. Se export falhar, marcar `failed` com erro detalhado.”  
  
Aplicar correção do modo simples para templates dinâmicos `tpl-*`: tratar qualquer `selectedTemplate.id` iniciado por `tpl-` como Founder Native/Tweet Style, forçar `count=1` no frontend e backend, derivar `visualMode` corretamente, ajustar o BatchSummary para exibir 1 criativo e manter ‘Gerar nova versão’ como único caminho para variações adicionais.”