import { createFileRoute, Navigate } from "@tanstack/react-router";
import { sanitizeAgendaParams } from "@/lib/agenda-search";

/**
 * A home (/) redireciona para /agenda usando <Navigate /> no componente.
 * Não usamos beforeLoad+redirect aqui porque durante o boot do router
 * pode causar "Could not find an active match from '/'".
 */
export const Route = createFileRoute("/")({
  validateSearch: (raw) => sanitizeAgendaParams(raw, { source: "url" }).search,
  component: RedirectToAgenda,
});

function RedirectToAgenda() {
  const search = Route.useSearch();
  return <Navigate to="/agenda" search={search} replace />;
}
