## Objetivo
Eliminar a aba "Templates" da navbar do /agenda e transformar os templates em **atalhos de criação rápidos** dentro do próprio Acelera IA, acima do Motor de Conteúdo. Um clique em "Usar Template" preenche o motor (objetivo, hook, texto, CTA, formato) instantaneamente.

## Escopo

### 1. Remover a aba "Templates" da navbar
Em `src/routes/agenda.tsx` (TABS, linha ~70), remover a entrada `{ to: "/agenda/templates", label: "Templates", ... }`.
- A rota `/agenda/templates` continua existindo no arquivo (não vamos quebrar links externos), mas some da navegação principal.
- Remover também o ícone `FileText` do import se ficar órfão.

### 2. Novo componente: `QuickTemplateShortcuts`
Criar `src/components/acelera/QuickTemplateShortcuts.tsx` que substitui o uso atual de `CreativeTemplateLibrary` dentro do AceleraIAPanel.

Características:
- Usa `generateDynamicTemplates(ctx)` (já existente em `src/lib/dynamic-templates.ts`) — gera 12 templates personalizados ao perfil, com `category`, `hook`, `caption`, `post_type`, `hashtags`, `kind` (que mapeia para objetivo).
- Layout: **scroll horizontal no mobile** (`flex overflow-x-auto snap-x`) e **grid responsivo** no desktop (`md:grid md:grid-cols-3 lg:grid-cols-4`).
- Cards compactos (~ 220px largura no mobile), com:
  - Badge de **Categoria** (cor de `CATEGORY_META`)
  - Linha **Objetivo** (derivada do `kind` → autoridade, dor, conversão, etc.)
  - **Título** (template.name)
  - **Mini preview** do hook + 2 primeiras linhas do caption
  - **CTA preview** (último parágrafo / linha do caption)
  - 2-3 **tags** (hashtags)
  - Botão primário **"Usar Template"** (full-width, dourado)
- Estética: aparência de "atalho" (chips/pílulas), não de "biblioteca técnica" — bordas suaves, hover com glow âmbar, animação de entrada stagger.

### 3. Mapeamento Template → Motor de Conteúdo
Criar helper em `QuickTemplateShortcuts.tsx`:

```text
kind → Objective (FastPostCreator)
─────────────────────────────────
autoridade, educativo, checklist, carrossel  → "authority"
dor, objecao, gancho_rapido                  → "engagement"
oportunidade, cta_consultivo, cta_comercial  → "conversion"
reel_curto, legenda_pronta                   → "founder_native"
```

Ao clicar em "Usar Template", o handler `onUseTemplate(template)` no AceleraIAPanel:
1. Extrai `headline = template.name`, `body = template.caption`, `cta = derivar do final do caption ou "Saiba Mais"`, `objective = mapKindToObjective(template.kind)`.
2. Atualiza estado existente: `setRenderConfig({ headline, cta })`, `setPain(body)`, `setSelectedTemplate(template)`.
3. Força reset do `FastPostCreator` adicionando `key={selectedTemplateId}` — assim o `useState(initialData)` interno re-inicializa com os novos valores.
4. Faz scroll suave até o Motor de Conteúdo (`scrollIntoView`) e dispara toast "Template aplicado — edite e gere".

### 4. Substituição no AceleraIAPanel
Em `src/components/acelera/AceleraIAPanel.tsx` (linha ~608-655):
- Trocar `<CreativeTemplateLibrary ... />` por `<QuickTemplateShortcuts onUseTemplate={handleUseTemplate} />`.
- O título da seção muda de "Biblioteca de Templates" para **"Atalhos rápidos"** com subtítulo "Clique para preencher o motor instantaneamente".
- Adicionar `key={selectedTemplate?.id ?? 'blank'}` no `<FastPostCreator>` para reset controlado.
- Manter `selectedTemplate` no estado (já existe).

### 5. O que NÃO muda (garantias)
- `CreativeTemplateLibrary` e `creative_templates` (tabela Supabase) permanecem intocados — caso a rota `/agenda/templates` ainda use, segue funcionando.
- `FastPostCreator`, motor de geração IA, `useAceleraBatch`, `RevisaoHumanaBlock`, fluxo de aprovação/agendamento: zero alteração.
- Rota `/agenda/templates` continua acessível por URL direta (apenas sai da navbar).

## Detalhes técnicos
- `derivar CTA do caption`: regex pega o último bloco que comece com `👉`, `🎯`, ou a última linha não-vazia se for curta (<60 chars).
- Categorias usam `CATEGORY_META` de `@/lib/agenda-api` (já importado em outros lugares).
- Mobile: `<div className="flex md:grid gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid-cols-3 lg:grid-cols-4">`.

## Arquivos tocados
- `src/routes/agenda.tsx` — remover tab
- `src/components/acelera/AceleraIAPanel.tsx` — trocar lib por shortcuts + handler
- `src/components/acelera/QuickTemplateShortcuts.tsx` — **novo**

## Resultado
Usuário entra em Acelera IA → vê 12 atalhos prontos do seu nicho → clica "Usar Template" → Motor de Conteúdo abaixo já preenchido → edita rápido → gera variações ou gera post completo. Tudo numa tela só.