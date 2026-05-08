import { createFileRoute, Navigate } from "@tanstack/react-router";
import { sanitizeAgendaParams } from "@/lib/agenda-search";

/**
 * A raiz (/) agora redireciona para o Cockpit Executivo (/home).
 */
export const Route = createFileRoute("/")({
  validateSearch: (raw) => sanitizeAgendaParams(raw, { source: "url" }).search,
  component: RedirectToHome,
});

function RedirectToHome() {
  const search = Route.useSearch();
  return <Navigate to="/home" search={search} replace />;
}
