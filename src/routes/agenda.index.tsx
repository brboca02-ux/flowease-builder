import { createFileRoute } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { AgendaPlanner } from "@/components/agenda/AgendaPlanner";

const now = new Date();

const agendaSearchSchema = z.object({
  view: fallback(z.enum(["month", "week"]), "month").default("month"),
  month: fallback(z.number().int().min(0).max(11), now.getMonth()).default(now.getMonth()),
  year: fallback(z.number().int().min(2024).max(2030), now.getFullYear()).default(
    now.getFullYear(),
  ),
  status: fallback(z.enum(["all", "draft", "scheduled", "posted", "error"]), "all").default("all"),
});

export const Route = createFileRoute("/agenda")({
  validateSearch: zodValidator(agendaSearchSchema),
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
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return <AgendaPlanner search={search} navigate={navigate} />;
}
