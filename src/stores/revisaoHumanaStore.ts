/**
 * Store global — Bloco 5 Revisão Humana (UI / mock).
 *
 * Sincroniza imediatamente o que é enviado de qualquer tela (ex: Rascunhos)
 * com o painel "Acelera IA → Bloco 5 — Revisão Humana", sem depender de backend.
 *
 * Garante:
 *  - dedupe por sourceId (anti clique-duplo / reenvio do mesmo rascunho)
 *  - máquina de estados consistente: gerado → em_revisao → pronto | rejeitado
 *  - persistência em localStorage para sobreviver a F5 / navegação entre rotas
 *  - merge transparente com os mocks já existentes (não quebra a UI atual)
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  RevisaoItem,
  RevisaoStatus,
  RevisaoFormat,
} from "@/components/acelera/revisao-humana-mock";

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

/** Estado lógico estendido do item — inclui aprovado/rejeitado para o lifecycle. */
export type ReviewLifecycle =
  | "gerado"
  | "em_revisao"
  | "pronto"
  | "aprovado"
  | "rejeitado";

/** Item gerenciado no store (extensão do RevisaoItem com lifecycle + origem). */
export type ReviewItem = Omit<RevisaoItem, "status"> & {
  /** Status visível no Bloco 5 — sempre um dos 3 valores do tab. */
  status: RevisaoStatus;
  /** Estado interno completo (inclui aprovado/rejeitado, que somem dos tabs). */
  lifecycle: ReviewLifecycle;
  /** ID da fonte original (post.id, draft.id…) para dedupe. */
  sourceId?: string;
  /** Timestamp epoch ms — substitui generatedMinutesAgo de forma estável. */
  sentAt: number;
};

/** Payload aceito pelo `sendToReview` — vindo de qualquer tela. */
export type SendToReviewInput = {
  /** ID estável da fonte (post / draft). Usado para dedupe. */
  sourceId: string;
  title: string;
  copy: string;
  thumbnail?: string;
  format?: RevisaoFormat;
  category?: string;
  prompt?: string;
  alerts?: string[];
};

/** Resultado da operação — útil para o caller dar feedback correto. */
export type SendToReviewResult =
  | { ok: true; created: true; item: ReviewItem }
  | { ok: true; created: false; item: ReviewItem; reason: "duplicate" }
  | { ok: false; reason: "invalid"; message: string };

type State = {
  items: Record<string, ReviewItem>;
  /** Lock anti clique-múltiplo — sourceIds em processamento. */
  inflight: Record<string, true>;
};

type Actions = {
  sendToReview: (input: SendToReviewInput) => SendToReviewResult;
  approve: (id: string) => void;
  reject: (id: string) => void;
  markInReview: (id: string) => void;
  markReady: (id: string) => void;
  updateCopy: (id: string, copy: string) => void;
  remove: (id: string) => void;
  reset: () => void;
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const DEFAULT_THUMB =
  "https://images.unsplash.com/photo-1611162616475-46b635cb6868?w=400&q=80";

const DEFAULT_PROMPT_BASE =
  "Criar criativo de anúncio Instagram (1:1) com identidade visual da campanha. Manter consistência de marca, hierarquia visual e legibilidade da headline. Estilo profissional, alto impacto, persuasivo. PT-BR, sem watermarks.";

function buildId(sourceId: string): string {
  return `rh_${sourceId}`;
}

function deriveAlerts(copy: string, extra?: string[]): string[] | undefined {
  const found: string[] = [];
  const trimmed = (copy ?? "").trim();
  if (trimmed.length < 80) found.push("Copy curta demais (<80 chars)");
  if (!/(garanta|aproveite|clique|peça|saiba|confira|acesse|compre|baixe|inscreva|chame)/i.test(trimmed))
    found.push("Sem CTA explícito");
  const merged = [...found, ...(extra ?? [])];
  // dedupe simples
  const uniq = Array.from(new Set(merged));
  return uniq.length > 0 ? uniq : undefined;
}

function deriveStatus(alerts: string[] | undefined): RevisaoStatus {
  return alerts && alerts.length > 0 ? "em_revisao" : "gerado";
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export const useRevisaoHumanaStore = create<State & Actions>()(
  persist(
    (set, get) => ({
      items: {},
      inflight: {},

      sendToReview: (input) => {
        const sourceId = (input.sourceId ?? "").trim();
        const title = (input.title ?? "").trim();

        if (!sourceId) {
          return { ok: false, reason: "invalid", message: "sourceId obrigatório" };
        }
        if (!title) {
          return { ok: false, reason: "invalid", message: "title obrigatório" };
        }

        const id = buildId(sourceId);
        const state = get();

        // 1) Já existe → deduplica e devolve o existente.
        if (state.items[id]) {
          return {
            ok: true,
            created: false,
            item: state.items[id],
            reason: "duplicate",
          };
        }

        // 2) Lock anti clique-múltiplo (mesmo source sendo enviado em paralelo).
        if (state.inflight[sourceId]) {
          // Tratamos como duplicate silencioso — o primeiro vencerá.
          // Devolvemos um item "fantasma" mínimo para o caller não quebrar.
          const ghost: ReviewItem = {
            id,
            sourceId,
            title,
            copy: input.copy ?? "",
            thumbnail: input.thumbnail ?? DEFAULT_THUMB,
            format: input.format ?? "Instagram Feed",
            category: input.category ?? "Geral",
            prompt: input.prompt ?? DEFAULT_PROMPT_BASE,
            status: "gerado",
            lifecycle: "gerado",
            generatedMinutesAgo: 0,
            sentAt: Date.now(),
          };
          return { ok: true, created: false, item: ghost, reason: "duplicate" };
        }

        // 3) Cria novo item.
        set((s) => ({ inflight: { ...s.inflight, [sourceId]: true } }));

        const alerts = deriveAlerts(input.copy ?? "", input.alerts);
        const status = deriveStatus(alerts);
        const item: ReviewItem = {
          id,
          sourceId,
          title,
          copy: input.copy ?? "",
          thumbnail: input.thumbnail ?? DEFAULT_THUMB,
          format: input.format ?? "Instagram Feed",
          category: input.category ?? "Geral",
          prompt: input.prompt ?? DEFAULT_PROMPT_BASE,
          alerts,
          status,
          lifecycle: status === "em_revisao" ? "em_revisao" : "gerado",
          generatedMinutesAgo: 0,
          sentAt: Date.now(),
        };

        set((s) => {
          const nextInflight = { ...s.inflight };
          delete nextInflight[sourceId];
          return {
            items: { ...s.items, [id]: item },
            inflight: nextInflight,
          };
        });

        return { ok: true, created: true, item };
      },

      approve: (id) =>
        set((s) => {
          const cur = s.items[id];
          if (!cur) return s;
          // Idempotente — aprovar item já aprovado é no-op.
          if (cur.lifecycle === "aprovado") return s;
          return {
            items: {
              ...s.items,
              [id]: { ...cur, status: "pronto", lifecycle: "aprovado" },
            },
          };
        }),

      reject: (id) =>
        set((s) => {
          const cur = s.items[id];
          if (!cur) return s;
          if (cur.lifecycle === "rejeitado") return s;
          return {
            items: {
              ...s.items,
              [id]: { ...cur, status: cur.status, lifecycle: "rejeitado" },
            },
          };
        }),

      markInReview: (id) =>
        set((s) => {
          const cur = s.items[id];
          if (!cur || cur.lifecycle === "rejeitado" || cur.lifecycle === "aprovado")
            return s;
          return {
            items: {
              ...s.items,
              [id]: { ...cur, status: "em_revisao", lifecycle: "em_revisao" },
            },
          };
        }),

      markReady: (id) =>
        set((s) => {
          const cur = s.items[id];
          if (!cur || cur.lifecycle === "rejeitado" || cur.lifecycle === "aprovado")
            return s;
          return {
            items: {
              ...s.items,
              [id]: { ...cur, status: "pronto", lifecycle: "pronto" },
            },
          };
        }),

      updateCopy: (id, copy) =>
        set((s) => {
          const cur = s.items[id];
          if (!cur) return s;
          const alerts = deriveAlerts(copy, undefined);
          return {
            items: {
              ...s.items,
              [id]: { ...cur, copy, alerts },
            },
          };
        }),

      remove: (id) =>
        set((s) => {
          if (!s.items[id]) return s;
          const next = { ...s.items };
          delete next[id];
          return { items: next };
        }),

      reset: () => set({ items: {}, inflight: {} }),
    }),
    {
      name: "revisao-humana-store-v1",
      storage: createJSONStorage(() => localStorage),
      // Não persistimos o lock inflight — só faz sentido no runtime atual.
      partialize: (state) => ({ items: state.items }),
      version: 1,
    },
  ),
);

/* ------------------------------------------------------------------ */
/* Helpers puros (NÃO passar como seletor para o hook do Zustand —     */
/* eles criam novas referências a cada chamada e causariam loops).     */
/* Use sempre dentro de useMemo no componente, com `items` como dep.   */
/* ------------------------------------------------------------------ */

/** Itens visíveis no painel: oculta rejeitados; aprovados continuam em "pronto". */
export function computeVisibleItems(
  items: Record<string, ReviewItem>,
): ReviewItem[] {
  return Object.values(items)
    .filter((i) => i.lifecycle !== "rejeitado")
    .sort((a, b) => b.sentAt - a.sentAt);
}

/** True se o sourceId já foi enviado anteriormente. */
export function isAlreadySent(
  items: Record<string, ReviewItem>,
  sourceId: string,
): boolean {
  return Boolean(items[buildId(sourceId)]);
}
