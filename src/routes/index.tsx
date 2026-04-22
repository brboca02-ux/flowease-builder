import { createFileRoute, redirect } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

const now = new Date();

const agendaSearchSchema = z.object({
  view: fallback(z.enum(["month", "week"]), "month").default("month"),
  month: fallback(z.number().int().min(0).max(11), now.getMonth()).default(now.getMonth()),
  year: fallback(z.number().int().min(2024).max(2030), now.getFullYear()).default(
    now.getFullYear(),
  ),
  status: fallback(z.enum(["all", "draft", "scheduled", "posted", "error"]), "all").default("all"),
});

/**
 * A home (/) redireciona para /agenda para que o layout com TabNav
 * (Calendário, Hoje, Rascunhos, Aprovação, Tendências, Templates,
 * Saúde, Debug, Setup Make, Ajustes) seja sempre exibido.
 */
export const Route = createFileRoute("/")({
  validateSearch: zodValidator(agendaSearchSchema),
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/agenda", search });
  },
});
