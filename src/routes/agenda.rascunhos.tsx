import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Rota legada. Toda a gestão de rascunhos foi unificada em /agenda/acelera-ia.
 * Mantemos este arquivo apenas para redirecionar acessos antigos sem quebrar links.
 */
export const Route = createFileRoute("/agenda/rascunhos")({
  beforeLoad: () => {
    throw redirect({ to: "/agenda/acelera-ia" });
  },
});
