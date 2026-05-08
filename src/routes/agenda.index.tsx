import { createFileRoute } from "@tanstack/react-router";
import { sanitizeAgendaParams } from "@/lib/agenda-search";
import { AgendaPlanner } from "@/components/agenda/AgendaPlanner";

export const Route = createFileRoute("/agenda/")({
  validateSearch: (raw) => sanitizeAgendaParams(raw, { source: "url" }).search,
  head: () => ({
    meta: [
      { title: "Calendário — Agenda Instagram" },
      {
        name: "description",
        content: "Calendário visual mensal para criar, agendar e publicar posts no Instagram.",
      },
    ],
  }),
  component: AgendaCalendar,
});

function AgendaCalendar() {
  return <AgendaPlanner />;
}
