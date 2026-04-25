import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Rota legada. Toda a gestão de rascunhos foi unificada em /agenda/acelera-ia.
 * Redireciona links antigos preservando draftId e setando a aba correta.
 */
export const Route = createFileRoute("/agenda/rascunhos")({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/agenda/acelera-ia",
      search: {
        ...search,
        tab: "drafts", // Força a aba de rascunhos no novo destino
      },
    });
  },
});

