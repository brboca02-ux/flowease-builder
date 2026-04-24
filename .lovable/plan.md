

# Plano — Bloco 5: Revisão Humana (UI mockada dentro do Acelera IA)

Implementação **exclusivamente UI**, com dados mockados. Sem mexer em backend, banco, auth, rotas, hooks reais ou automações.

---

## Arquivos

| Arquivo | Ação |
|---|---|
| `src/components/acelera/RevisaoHumanaBlock.tsx` | **criar** — bloco principal |
| `src/components/acelera/RevisaoDrawer.tsx` | **criar** — drawer de revisão |
| `src/components/acelera/revisao-humana-mock.ts` | **criar** — tipos + dados mockados |
| `src/components/acelera/AceleraIAPanel.tsx` | editar — montar bloco entre Bloco 4 e CTA |

---

## 1. `revisao-humana-mock.ts`

```ts
export type RevisaoStatus = "gerado" | "em_revisao" | "pronto";
export type RevisaoFormat = "Instagram Feed" | "Stories" | "Reels" | "Carrossel";

export type RevisaoItem = {
  id: string;
  thumbnail: string;
  title: string;
  copy: string;          // copy completa (editável no drawer)
  format: RevisaoFormat;
  category: string;
  status: RevisaoStatus;
  generatedMinutesAgo: number;
  prompt: string;
  alerts?: string[];
};
```

Array com **20 itens** distribuídos: 12 `gerado`, 5 `em_revisao`, 3 `pronto`. Thumbnails via `https://images.unsplash.com/...` (categorias variadas: comida, moda, fitness, café, viagem). Cada item tem prompt mock representativo (~200 chars) e 0–2 alertas (ex: `"Copy curta demais (<80 chars)"`, `"Sem CTA explícito"`).

---

## 2. `RevisaoHumanaBlock.tsx`

Visual seguindo o mock (dark + borda roxa sutil):

```text
┌─ Card border-violet-500/30 bg-violet-950/20 ───────────────────────────────┐
│  🏷  BLOCO 5 — Revisão Humana  [NOVO]                                       │
│  Revise os conteúdos gerados antes do agendamento. Aprove, ajuste ou       │
│  rejeite.                                                                   │
│                          [📦 12 Gerados] [⚠ 5 Precisam revisão] [✓ 3 Prontos] │
├─────────────────────────────────────────────────────────────────────────────┤
│  [ Gerados (12) | Em Revisão (5) | Prontos para Agendar (3) ]              │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │  thumb 1:1   │  │              │  │              │  │              │   │
│  │              │  │              │  │              │  │              │   │
│  ├──────────────┤  │              │  │              │  │              │   │
│  │ Promoção…    │  │              │  │              │  │              │   │
│  │ Instagram    │  │              │  │              │  │              │   │
│  │ ● Precisa…   │  │              │  │              │  │              │   │
│  │ Cat: Promoção│  │              │  │              │  │              │   │
│  │ Gerado há 2h │  │              │  │              │  │              │   │
│  │ [  Revisar ] │  │              │  │              │  │              │   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Estrutura técnica:**
- `Card` (shadcn) com `className="border-violet-500/30 bg-gradient-to-br from-violet-950/30 via-slate-950/40 to-slate-950/60 backdrop-blur"`
- Header: ícone `Tag` (lucide) em pill violeta + título mono uppercase + `Badge variant="secondary"` "Novo" em violeta + 3 badges de contagem (cores: violet/amber/emerald)
- `Tabs` shadcn — `defaultValue="gerado"`, valores `"gerado" | "em_revisao" | "pronto"`. Cada `TabsContent` filtra `MOCK_ITEMS` pelo status.
- Grid responsivo: `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3`
- Empty state por tab: ícone `Inbox` + texto "Nenhum item neste estado"
- **Sem** botão "Ver todos" (removido por não navegar)
- Rodapé interno: `Alert` slim com 💡 dica de UX

**Card interno** (`RevisaoCard`):
- thumbnail `aspect-square rounded-lg object-cover` com hover scale-[1.02]
- título `font-semibold text-sm text-white` (line-clamp-1)
- formato em texto mudo `text-xs text-white/50`
- linha de status: dot colorido + label (`amber` em_revisao, `emerald` pronto, `violet` gerado)
- "Categoria: X" e "Gerado há Xh" (`text-[11px] text-white/40`)
- **Único botão**: `<Button variant="outline" size="sm">Revisar</Button>` (full width). **Sem dropdown** de ações no card.
- Badge de alerta no canto superior da thumb se `alerts.length > 0` (ícone `AlertTriangle` âmbar, tooltip nativo via `title`)

State local: `selectedItem: RevisaoItem | null`. Clicar em "Revisar" → `setSelectedItem(item)` → abre `RevisaoDrawer`.

---

## 3. `RevisaoDrawer.tsx`

Usa `Sheet` shadcn (`side="right"`, `className="w-full sm:max-w-2xl overflow-y-auto bg-slate-950 border-l border-violet-500/30 text-white"`).

```text
┌─ Revisar Criativo                                    [×]
├──────────────────────────────────────────────────────────
│  ┌────────────────────────────────┐
│  │                                │
│  │     imagem grande 1:1          │
│  │     (rounded-xl border)        │
│  │                                │
│  └────────────────────────────────┘
│
│  Promoção Verão                          ● Precisa revisão
│  [Instagram Feed]  [Promoção]
│
│  ⚠ Alertas
│  • Copy curta demais (<80 chars)
│  • Sem CTA explícito
│
│  📝 Copy completa
│  ┌──────────────────────────────────┐
│  │ Textarea editável (rows=6)       │
│  └──────────────────────────────────┘
│
│  ⚙️ Prompt usado          [▼ expandir]
│  ┌──────────────────────────────────┐
│  │ <pre> prompt completo </pre>     │ (collapsible)
│  └──────────────────────────────────┘
│
├──────────────────────────────────────────────────────────
│  [ Editar Copy ]  [ 🔄 Regenerar ]
│  [ ✗ Rejeitar ]   [ ✓ Aprovar e Agendar ] (primary violet)
└──────────────────────────────────────────────────────────
```

**Comportamento (mock — sem API):**
- `Editar Copy` → foca no textarea + `toast.info("Modo de edição")`
- `Regenerar` → `toast.message("Regenerando variação… (mock)")`, fecha drawer após 800ms
- `Rejeitar` → `toast.error("Item rejeitado (mock)")`, fecha
- `Aprovar e Agendar` → `toast.success("Aprovado e enviado para agendamento (mock)")`, fecha

State interno: `copyDraft` (controlado pelo textarea, inicializado com `item.copy`), `promptOpen` (collapsible).

A11y: `Sheet` Radix entrega `role="dialog"`, focus trap, `Esc` para fechar nativamente.

---

## 4. Integração em `AceleraIAPanel.tsx`

Único ponto de edição — dentro do `<motion.div key="setup">`, **após** o `<div>` que fecha as duas colunas (PromptAutoEditor + VariationToggles) e **antes** do `<div className="lg:col-span-2">` que contém o CTA "Visualizar Prompt Final":

```tsx
{/* Bloco 5 — Revisão Humana (mockado, UI only) */}
<div className="lg:col-span-2">
  <RevisaoHumanaBlock />
</div>

{/* CTA bar — JÁ EXISTE, mantido intacto */}
<div className="lg:col-span-2">
  ...
</div>
```

Adicionar 1 import no topo: `import { RevisaoHumanaBlock } from "./RevisaoHumanaBlock";`

Estágio "active" e todo o resto do painel ficam **intactos**.

---

## Responsividade

- `<640px`: 1 card por linha, drawer 100% width, tabs com scroll horizontal
- `≥640px`: 2 cards por linha, drawer 32rem
- `≥1280px`: 4 cards por linha (matching o mock)

---

## Validação

- `tsc --noEmit` limpo (sem novas deps)
- Conferir visual no preview em `/agenda/acelera-ia`
- Vitest segue 4/4 (sem novos testes nesta etapa por ser puramente visual mock)

